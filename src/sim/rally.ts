import { shortestDelta } from '../angles'
import { COURT, FIREBALL, HORIZONTAL_FOV_DEG } from '../tuning'
import {
  advance,
  farSurface,
  headingOf,
  nextContact,
  outwardVelocity,
  passShield,
  placeOnShield,
  reflectCorner,
  reflectShield,
  reflectWall,
  shieldAligned,
  type BallBody,
  type SurfaceId,
} from './court'

export type TrailPoint = { x: number; z: number; age: number }

export type Fireball = BallBody & {
  id: string
  color: number
  trail: TrailPoint[]
  edgeSide: 'left' | 'right' | null
}

export type Flash = {
  x: number
  z: number
  surface: SurfaceId
  age: number
}

export type EdgeCue = {
  side: 'left' | 'right'
  time: number
  color: number
  ballId: string
  /** Degrees beyond the horizontal field of view. */
  marginDeg: number
}

export type RallyInput = {
  aimHeadingDeg: number
  catchArmed: boolean
  release: boolean
  gripValid: boolean
}

export type RallyState = {
  balls: Fireball[]
  held: { id: string; color: number } | null
  elapsed: number
  spawnIndex: number
  flashes: Flash[]
  targetGlow: number
  targetHits: number
  cues: EdgeCue[]
}

type Spawn = {
  time: number
  id: string
  color: number
  x: number
  z: number
  vx: number
  vz: number
}

/** Drill 1, then the paired arrivals. The second pair has the shorter gap. */
const SPAWNS: readonly Spawn[] = [
  { time: 1.1, id: 'reader', color: FIREBALL.amber, x: -1.4, z: -12, vx: 2.15, vz: 0.55 },
  { time: 8.5, id: 'amber-1', color: FIREBALL.amber, x: 0.15, z: -18, vx: 0.08, vz: 2.7 },
  { time: 12.4, id: 'blue-1', color: FIREBALL.blue, x: 5.4, z: -15, vx: -1.05, vz: 2.55 },
  { time: 17.2, id: 'amber-2', color: FIREBALL.amber, x: -0.2, z: -17, vx: 0.12, vz: 2.9 },
  { time: 18.7, id: 'blue-2', color: FIREBALL.blue, x: 5.1, z: -14, vx: -1.15, vz: 2.85 },
]

const TRAIL_LIFE = 0.62
const FLASH_LIFE = 0.38
const BEHIND_DEG = 150
const EDGE_BLEND_DEG = 4
const THREAT_HORIZON = 8

export function createRally(): RallyState {
  return {
    balls: [],
    held: null,
    elapsed: 0,
    spawnIndex: 0,
    flashes: [],
    targetGlow: 0,
    targetHits: 0,
    cues: [],
  }
}

function remember(ball: Fireball): void {
  ball.trail.push({ x: ball.x, z: ball.z, age: 0 })
  if (ball.trail.length > 28) ball.trail.shift()
}

function spawn(spawnAt: Spawn): Fireball {
  const ball: Fireball = {
    id: spawnAt.id,
    color: spawnAt.color,
    x: spawnAt.x,
    z: spawnAt.z,
    vx: spawnAt.vx,
    vz: spawnAt.vz,
    trail: [],
    edgeSide: null,
  }
  remember(ball)
  return ball
}

function moveBalls(state: RallyState, dt: number, input: RallyInput): void {
  const active = state.balls.map((ball) => ({ ball, consumed: 0 }))
  for (let guard = 0; guard < 32; guard += 1) {
    let best: {
      index: number
      when: number
      contact: NonNullable<ReturnType<typeof nextContact>>
    } | null = null
    for (let index = 0; index < active.length; index += 1) {
      const item = active[index]!
      if (!state.balls.includes(item.ball)) continue
      const left = dt - item.consumed
      if (left <= 1e-6) continue
      const contact = nextContact(item.ball, left)
      if (!contact) continue
      const when = item.consumed + contact.t
      if (!best || when < best.when) best = { index, when, contact }
    }
    if (!best) break
    const item = active[best.index]!
    const ball = item.ball
    advance(ball, best.contact.t)
    item.consumed += best.contact.t
    const contact = best.contact
    if (contact.kind === 'shield') {
      ball.x = contact.x
      ball.z = contact.z
      const aligned = shieldAligned(ball.x, ball.z, input.aimHeadingDeg)
      if (aligned && input.catchArmed && state.held === null) {
        state.held = { id: ball.id, color: ball.color }
        state.balls = state.balls.filter((candidate) => candidate.id !== ball.id)
        state.flashes.push({ x: ball.x, z: ball.z, surface: 'shield', age: 0 })
        item.consumed = dt
        continue
      }
      if (aligned && state.held === null) {
        reflectShield(ball)
        state.flashes.push({ x: ball.x, z: ball.z, surface: 'shield', age: 0 })
        remember(ball)
        continue
      }
      passShield(ball)
      remember(ball)
      continue
    }
    if (contact.kind === 'corner') {
      reflectCorner(ball)
      state.flashes.push({ x: ball.x, z: ball.z, surface: contact.surfaces[0], age: 0 })
      remember(ball)
      continue
    }
    const surface = contact.surface === 'far' ? farSurface(ball.x) : contact.surface
    reflectWall(ball, contact.surface)
    if (surface === 'target') {
      state.targetGlow = 1
      state.targetHits += 1
    }
    state.flashes.push({ x: ball.x, z: ball.z, surface, age: 0 })
    remember(ball)
  }
  for (const item of active) {
    if (!state.balls.includes(item.ball)) continue
    const left = dt - item.consumed
    if (left > 1e-6) {
      advance(item.ball, left)
      remember(item.ball)
    }
  }
}

function defenseArrival(ball: Fireball): { time: number; bearingDeg: number } | null {
  const contact = nextContact(ball, THREAT_HORIZON)
  if (!contact || contact.kind !== 'shield') return null
  return { time: contact.t, bearingDeg: headingOf(contact.x, contact.z) }
}

function updateCues(state: RallyState, aimHeadingDeg: number): void {
  const halfView = HORIZONTAL_FOV_DEG / 2
  const found: EdgeCue[] = []
  for (const ball of state.balls) {
    const arrival = defenseArrival(ball)
    if (!arrival) {
      ball.edgeSide = null
      continue
    }
    const delta = shortestDelta(aimHeadingDeg, arrival.bearingDeg)
    const margin = Math.abs(delta) - halfView
    if (margin <= 0) {
      ball.edgeSide = null
      continue
    }
    const side =
      Math.abs(delta) > BEHIND_DEG && ball.edgeSide
        ? ball.edgeSide
        : delta > 0
          ? 'right'
          : 'left'
    ball.edgeSide = side
    found.push({
      side,
      time: arrival.time,
      color: ball.color,
      ballId: ball.id,
      marginDeg: margin,
    })
  }
  const cues: EdgeCue[] = []
  for (const side of ['left', 'right'] as const) {
    const soonest = found
      .filter((cue) => cue.side === side)
      .sort((a, b) => a.time - b.time)[0]
    if (soonest) cues.push(soonest)
  }
  state.cues = cues
}

export function cueStrength(cue: EdgeCue): number {
  const urgency = Math.min(1, Math.max(0, (2.6 - cue.time) / 2.6))
  const edge = Math.min(1, cue.marginDeg / EDGE_BLEND_DEG)
  return urgency * edge
}

function throwHeld(state: RallyState, aimHeadingDeg: number): void {
  if (!state.held) return
  const place = placeOnShield(aimHeadingDeg)
  const velocity = outwardVelocity(aimHeadingDeg, COURT.throwSpeed)
  const ball: Fireball = {
    id: state.held.id,
    color: state.held.color,
    x: place.x,
    z: place.z,
    vx: velocity.vx,
    vz: velocity.vz,
    trail: [],
    edgeSide: null,
  }
  remember(ball)
  state.balls.push(ball)
  state.held = null
}

export function stepRally(state: RallyState, dt: number, input: RallyInput): void {
  if (input.release && input.gripValid && state.held) throwHeld(state, input.aimHeadingDeg)

  while (state.spawnIndex < SPAWNS.length && SPAWNS[state.spawnIndex]!.time <= state.elapsed) {
    state.balls.push(spawn(SPAWNS[state.spawnIndex]!))
    state.spawnIndex += 1
  }

  moveBalls(state, dt, input)

  for (const ball of state.balls) {
    for (const point of ball.trail) point.age += dt
    ball.trail = ball.trail.filter((point) => point.age <= TRAIL_LIFE)
  }
  for (const flash of state.flashes) flash.age += dt
  state.flashes = state.flashes.filter((flash) => flash.age <= FLASH_LIFE)
  state.targetGlow = Math.max(0, state.targetGlow - dt * 0.85)
  state.elapsed += dt
  updateCues(state, input.aimHeadingDeg)
}
