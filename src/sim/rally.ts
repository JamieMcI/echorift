import { degToRad, radToDeg, shortestDelta } from '../angles'
import { COURT, FIREBALL, FORTRESS, HORIZONTAL_FOV_DEG, PORTRAIT_WIDTH_OVER_HEIGHT } from '../tuning'
import { launchSpeed } from './charge'
import {
  advance,
  ballClimb,
  ballHeight,
  farSurface,
  headingOf,
  nextContact,
  passShield,
  reflectFaces,
  reflectShield,
  reflectWall,
  shieldAligned,
  type Contact,
  type SurfaceId,
} from './court'
import {
  ballPlanePitch,
  defenseDirection,
  farCenter,
  fragmentBurst,
  nextCore,
  nextFarPlate,
  nextNearTile,
  type Fragment,
  type ShellHit,
} from './dome'

export type TrailPoint = { x: number; y: number; z: number; age: number }

export type CueSide =
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'

export type Fireball = {
  id: string
  color: number
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  trail: TrailPoint[]
  edgeSide: CueSide | null
}

export type Flash = {
  x: number
  y: number
  z: number
  surface: SurfaceId
  age: number
}

export type EdgeCue = {
  side: CueSide
  time: number
  color: number
  ballId: string
  /** Degrees beyond the relevant field of view. */
  marginDeg: number
}

export type HeldBall = {
  id: string
  color: number
  incomingSpeed: number
  caughtAt: number
}

export type RallyInput = {
  aimHeadingDeg: number
  aimPitchDeg?: number
  elevated?: boolean
  catchArmed: boolean
  release: boolean
  gripValid: boolean
}

export type RallyState = {
  balls: Fireball[]
  held: HeldBall | null
  elapsed: number
  spawnIndex: number
  flashes: Flash[]
  targetGlow: number
  targetHits: number
  cues: EdgeCue[]
  brokenNear: string[]
  brokenFar: string[]
  fragments: Fragment[]
  breach: boolean
  farCoreGlow: number
  farPasses: number
  /** How many fireballs the court keeps, including one that is held. */
  ballLimit: number
}

type Spawn = {
  time: number
  id: string
  color: number
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
}

function lane(headingDeg: number, distance: number, speed: number, y = COURT.ballAltitude) {
  const heading = degToRad(headingDeg)
  const x = Math.sin(heading) * distance
  const z = -Math.cos(heading) * distance
  const length = Math.hypot(x, z) || 1
  return { x, y, z, vx: (-x / length) * speed, vy: 0, vz: (-z / length) * speed }
}

/**
 * Open-lane feeds. Nothing spawns inside either shell.
 * Charge balls repeat one straight arrival. The tile pair shares a heading the
 * opening shield does not cover. High and low arrivals differ only while elevated.
 */
const SPAWNS: readonly Spawn[] = [
  { time: 1.1, id: 'reader', color: FIREBALL.amber, ...lane(8, 10, 2.4) },
  { time: 6, id: 'charge-1', color: FIREBALL.amber, ...lane(0, 11, FORTRESS.practiceSpeed) },
  { time: 11, id: 'charge-2', color: FIREBALL.amber, ...lane(0, 11, FORTRESS.practiceSpeed) },
  { time: 16, id: 'charge-3', color: FIREBALL.blue, ...lane(0, 11, FORTRESS.practiceSpeed) },
  { time: 21, id: 'tile-1', color: FIREBALL.amber, ...lane(24, 8, 7) },
  { time: 23.2, id: 'tile-2', color: FIREBALL.blue, ...lane(24, 8, 7) },
  { time: 27, id: 'high-right', color: FIREBALL.blue, x: 5.2, y: 2.8, z: -10, vx: -1.5, vy: -0.35, vz: 3.2 },
  { time: 30, id: 'low', color: FIREBALL.amber, x: 0.2, y: 0.5, z: -9, vx: 0, vy: 0.15, vz: 4 },
]

const TRAIL_LIFE = 0.62
const FLASH_LIFE = 0.38
const FRAGMENT_LIFE = 0.7
const BEHIND_DEG = 150
const EDGE_BLEND_DEG = 4
const THREAT_HORIZON = 8

const FLAT_SIDES = ['left', 'right'] as const
export const CUE_SIDES = [
  'left',
  'right',
  'top',
  'bottom',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
] as const satisfies readonly CueSide[]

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
    brokenNear: [],
    brokenFar: [],
    fragments: [],
    breach: false,
    farCoreGlow: 0,
    farPasses: 0,
    ballLimit: 1,
  }
}

export function resetFortress(state: RallyState): void {
  state.brokenNear = []
  state.brokenFar = []
  state.fragments = []
  state.breach = false
  state.farCoreGlow = 0
  state.farPasses = 0
}

function remember(ball: Fireball): void {
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, age: 0 })
  if (ball.trail.length > 28) ball.trail.shift()
}

function spawn(spawnAt: Spawn): Fireball {
  const ball: Fireball = {
    id: spawnAt.id,
    color: spawnAt.color,
    x: spawnAt.x,
    y: spawnAt.y,
    z: spawnAt.z,
    vx: spawnAt.vx,
    vy: spawnAt.vy,
    vz: spawnAt.vz,
    trail: [],
    edgeSide: null,
  }
  remember(ball)
  return ball
}

function aimPitch(input: RallyInput): number {
  return input.elevated ? (input.aimPitchDeg ?? 0) : 0
}

function coversShield(x: number, y: number, z: number, input: RallyInput): boolean {
  if (!input.elevated) return shieldAligned(x, z, input.aimHeadingDeg)
  const aim = defenseDirection(input.aimHeadingDeg, aimPitch(input), true)
  const length = Math.hypot(x, y, z) || 1
  const dot = Math.min(1, Math.max(-1, (aim.x * x + aim.y * y + aim.z * z) / length))
  return radToDeg(Math.acos(dot)) <= COURT.shieldWidthDeg / 2
}

type Arrival =
  | Contact
  | ({ kind: 'near-tile' } & ShellHit)
  | ({ kind: 'far-plate' } & ShellHit)
  | ({ kind: 'near-core' } & ShellHit)
  | ({ kind: 'far-core' } & ShellHit)

function earliest(candidates: Arrival[]): Arrival | null {
  let best: Arrival | null = null
  for (const hit of candidates) {
    if (!best || hit.t < best.t) best = hit
  }
  return best
}

function probe(ball: Fireball, timeLeft: number, input: RallyInput, state: RallyState): Arrival | null {
  const candidates: Arrival[] = []
  const wall = nextContact(ball, timeLeft, input.elevated === true)
  if (wall) candidates.push(wall)
  const tile = nextNearTile(ball, timeLeft, state.brokenNear)
  if (tile) candidates.push({ kind: 'near-tile', ...tile })
  const plate = nextFarPlate(ball, timeLeft, state.brokenFar)
  if (plate) candidates.push({ kind: 'far-plate', ...plate })
  const core = nextCore(ball, timeLeft, { x: 0, z: 0 })
  if (core) candidates.push({ kind: 'near-core', ...core })
  const farCore = nextCore(ball, timeLeft, { x: farCenter().x, z: farCenter().z })
  if (farCore) candidates.push({ kind: 'far-core', ...farCore })
  return earliest(candidates)
}

function dropBall(state: RallyState, id: string): void {
  state.balls = state.balls.filter((candidate) => candidate.id !== id)
}

function flashAt(state: RallyState, ball: Fireball, surface: SurfaceId): void {
  state.flashes.push({ x: ball.x, y: ball.y, z: ball.z, surface, age: 0 })
}

function catchBall(state: RallyState, ball: Fireball): void {
  const incoming = Math.hypot(ball.vx, ball.vy, ball.vz)
  state.held = {
    id: ball.id,
    color: ball.color,
    incomingSpeed: incoming > 0.05 ? incoming : FORTRESS.practiceSpeed,
    caughtAt: state.elapsed,
  }
  dropBall(state, ball.id)
}

function breakShell(state: RallyState, ball: Fireball, id: string, shell: 'near' | 'far'): void {
  const list = shell === 'near' ? state.brokenNear : state.brokenFar
  if (!list.includes(id)) list.push(id)
  state.fragments.push(...fragmentBurst(ball.x, ball.y, ball.z, shell))
  flashAt(state, ball, shell === 'near' ? 'near-tile' : 'far-plate')
}

/** Reflect off a dome and step back into the court so the same shell is not hit again. */
function bounceShell(ball: Fireball, center: { x: number; y: number; z: number }, elevated: boolean): void {
  const y = elevated ? ballHeight(ball) : 0
  const ox = ball.x - center.x
  const oy = y - center.y
  const oz = ball.z - center.z
  const length = Math.hypot(ox, oy, oz) || 1
  const nx = ox / length
  const ny = oy / length
  const nz = oz / length
  const vy = ballClimb(ball)
  const dot = ball.vx * nx + vy * ny + ball.vz * nz
  ball.vx -= 2 * dot * nx
  ball.vy = elevated ? vy - 2 * dot * ny : 0
  ball.vz -= 2 * dot * nz
  const step = 0.16
  ball.x += nx * step
  ball.z += nz * step
  if (elevated && ball.y !== undefined) ball.y = y + ny * step
}

function moveBalls(state: RallyState, dt: number, input: RallyInput): void {
  if (!input.elevated) {
    for (const ball of state.balls) {
      ball.y = COURT.ballAltitude
      ball.vy = 0
    }
  }
  const active = state.balls.map((ball) => ({ ball, consumed: 0 }))
  for (let guard = 0; guard < 40; guard += 1) {
    let best: { index: number; when: number; contact: Arrival } | null = null
    for (let index = 0; index < active.length; index += 1) {
      const item = active[index]!
      if (!state.balls.includes(item.ball)) continue
      const left = dt - item.consumed
      if (left <= 1e-6) continue
      const contact = probe(item.ball, left, input, state)
      if (!contact) continue
      const when = item.consumed + contact.t
      if (!best || when < best.when) best = { index, when, contact }
    }
    if (!best) break
    const item = active[best.index]!
    const ball = item.ball
    advance(ball, best.contact.t)
    item.consumed += best.contact.t
    const removed = meet(state, ball, best.contact, input)
    if (removed) item.consumed = dt
    else remember(ball)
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

function meet(state: RallyState, ball: Fireball, contact: Arrival, input: RallyInput): boolean {
  switch (contact.kind) {
    case 'shield': {
      ball.x = contact.x
      ball.y = contact.y
      ball.z = contact.z
      const open = coversShield(ball.x, ball.y, ball.z, input) && state.held === null
      if (!open) {
        passShield(ball)
        return false
      }
      flashAt(state, ball, 'shield')
      if (input.catchArmed) {
        catchBall(state, ball)
        return true
      }
      reflectShield(ball, input.elevated === true)
      return false
    }
    case 'near-tile':
      breakShell(state, ball, contact.id, 'near')
      bounceShell(ball, { x: 0, y: 0, z: 0 }, input.elevated === true)
      return false
    case 'far-plate':
      breakShell(state, ball, contact.id, 'far')
      bounceShell(ball, farCenter(), input.elevated === true)
      return false
    case 'near-core':
      state.breach = true
      flashAt(state, ball, 'core')
      dropBall(state, ball.id)
      return true
    case 'far-core':
      state.farCoreGlow = 1
      state.farPasses += 1
      passThrough(ball)
      return false
    case 'corner':
      reflectFaces(ball, contact.surfaces)
      flashAt(state, ball, contact.surfaces[0] ?? 'far')
      return false
    case 'wall': {
      const surface = contact.surface === 'far' ? farSurface(ball.x) : contact.surface
      reflectWall(ball, contact.surface)
      if (surface === 'target') {
        state.targetGlow = 1
        state.targetHits += 1
      }
      flashAt(state, ball, surface)
      return false
    }
  }
}

function passThrough(ball: Fireball): void {
  const speed = Math.hypot(ball.vx, ball.vy, ball.vz) || 1
  ball.x += (ball.vx / speed) * 0.12
  ball.y += (ball.vy / speed) * 0.12
  ball.z += (ball.vz / speed) * 0.12
}

function halfVerticalFov(): number {
  const halfHorizontal = degToRad(HORIZONTAL_FOV_DEG) / 2
  return radToDeg(Math.atan(Math.tan(halfHorizontal) / PORTRAIT_WIDTH_OVER_HEIGHT))
}

function pitchOf(x: number, y: number, z: number): number {
  const radius = Math.hypot(x, y, z) || 1
  return radToDeg(Math.asin(Math.min(1, Math.max(-1, y / radius))))
}

/** Keep the previous left or right when the ball is nearly straight behind the view. */
function stuckHorizontal(previous: CueSide | null, yaw: number): 'left' | 'right' | null {
  if (!previous || Math.abs(yaw) <= BEHIND_DEG) return null
  if (previous.endsWith('left')) return 'left'
  if (previous.endsWith('right')) return 'right'
  return null
}

function flatSide(yaw: number, previous: CueSide | null): 'left' | 'right' {
  if (Math.abs(yaw) > BEHIND_DEG && (previous === 'left' || previous === 'right')) return previous
  return yaw > 0 ? 'right' : 'left'
}

function elevatedSide(
  yaw: number,
  pitchDelta: number,
  halfView: number,
  halfVertical: number,
  previous: CueSide | null,
): CueSide | null {
  const outsideYaw = Math.abs(yaw) > halfView
  const outsidePitch = Math.abs(pitchDelta) > halfVertical
  if (!outsideYaw && !outsidePitch) return null
  const horizontal = outsideYaw ? (stuckHorizontal(previous, yaw) ?? (yaw > 0 ? 'right' : 'left')) : null
  const vertical = outsidePitch ? (pitchDelta > 0 ? 'top' : 'bottom') : null
  if (horizontal && vertical) return `${vertical}-${horizontal}`
  return horizontal ?? vertical
}

function defenseArrival(ball: Fireball, input: RallyInput): { time: number; x: number; y: number; z: number } | null {
  const contact = nextContact(ball, THREAT_HORIZON, input.elevated === true)
  if (!contact || contact.kind !== 'shield') return null
  return { time: contact.t, x: contact.x, y: contact.y, z: contact.z }
}

function updateCues(state: RallyState, input: RallyInput): void {
  const halfView = HORIZONTAL_FOV_DEG / 2
  const halfVertical = halfVerticalFov()
  const found: EdgeCue[] = []
  for (const ball of state.balls) {
    const arrival = defenseArrival(ball, input)
    if (!arrival) {
      ball.edgeSide = null
      continue
    }
    const yaw = shortestDelta(input.aimHeadingDeg, headingOf(arrival.x, arrival.z))
    const pitchDelta = pitchOf(arrival.x, arrival.y, arrival.z) - (ballPlanePitch() + aimPitch(input))
    const side = input.elevated
      ? elevatedSide(yaw, pitchDelta, halfView, halfVertical, ball.edgeSide)
      : Math.abs(yaw) > halfView
        ? flatSide(yaw, ball.edgeSide)
        : null
    ball.edgeSide = side
    if (!side) continue
    const margin = input.elevated
      ? Math.max(Math.abs(yaw) - halfView, Math.abs(pitchDelta) - halfVertical, 0)
      : Math.abs(yaw) - halfView
    found.push({ side, time: arrival.time, color: ball.color, ballId: ball.id, marginDeg: margin })
  }
  const sides = input.elevated ? CUE_SIDES : FLAT_SIDES
  const cues: EdgeCue[] = []
  for (const side of sides) {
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

function throwHeld(state: RallyState, input: RallyInput): void {
  if (!state.held) return
  const speed = launchSpeed(state.held.incomingSpeed, heldSeconds(state))
  const elevated = input.elevated === true
  const heading = degToRad(input.aimHeadingDeg)
  const along = elevated
    ? defenseDirection(input.aimHeadingDeg, aimPitch(input), true)
    : { x: Math.sin(heading), y: 0, z: -Math.cos(heading) }
  const distance = elevated
    ? COURT.shieldRadius + 0.15
    : Math.sqrt(Math.max(0.01, COURT.shieldRadius ** 2 - COURT.ballAltitude ** 2)) + 0.12
  const ball: Fireball = {
    id: state.held.id,
    color: state.held.color,
    x: along.x * distance,
    y: elevated ? along.y * distance : COURT.ballAltitude,
    z: along.z * distance,
    vx: along.x * speed,
    vy: elevated ? along.y * speed : 0,
    vz: along.z * speed,
    trail: [],
    edgeSide: null,
  }
  remember(ball)
  state.balls.push(ball)
  state.held = null
}

function population(state: RallyState): number {
  return state.balls.length + (state.held ? 1 : 0)
}

function introduce(state: RallyState): void {
  if (state.spawnIndex < SPAWNS.length) {
    state.balls.push(spawn(SPAWNS[state.spawnIndex]!))
    state.spawnIndex += 1
    return
  }
  const headings = [0, 22, -18, 36, -28]
  const heading = headings[state.spawnIndex % headings.length] ?? 0
  state.balls.push(spawn({
    time: state.elapsed,
    id: `feed-${state.spawnIndex}`,
    color: state.spawnIndex % 2 === 0 ? FIREBALL.amber : FIREBALL.blue,
    ...lane(heading, 11, FORTRESS.practiceSpeed),
  }))
  state.spawnIndex += 1
}

function removeOne(state: RallyState): void {
  const last = state.balls[state.balls.length - 1]
  if (last) dropBall(state, last.id)
  else state.held = null
}

/** Raise or lower how many fireballs are in play, up to the fortress maximum. */
export function adjustBalls(state: RallyState, delta: number): void {
  if (delta > 0) {
    if (population(state) >= FORTRESS.maxBalls) return
    introduce(state)
    state.ballLimit = population(state)
    return
  }
  if (delta < 0 && population(state) > 0) removeOne(state)
  state.ballLimit = population(state)
}

export function stepRally(state: RallyState, dt: number, input: RallyInput): void {
  if (input.release && input.gripValid && state.held) throwHeld(state, input)

  while (
    state.spawnIndex < SPAWNS.length &&
    SPAWNS[state.spawnIndex]!.time <= state.elapsed &&
    population(state) < state.ballLimit &&
    population(state) < FORTRESS.maxBalls
  ) {
    state.balls.push(spawn(SPAWNS[state.spawnIndex]!))
    state.spawnIndex += 1
  }

  moveBalls(state, dt, input)

  for (const ball of state.balls) {
    for (const point of ball.trail) point.age += dt
    ball.trail = ball.trail.filter((point) => point.age <= TRAIL_LIFE)
  }
  for (const fragment of state.fragments) {
    fragment.age += dt
    fragment.x += fragment.vx * dt
    fragment.y += fragment.vy * dt
    fragment.z += fragment.vz * dt
  }
  state.fragments = state.fragments.filter((fragment) => fragment.age <= FRAGMENT_LIFE)
  for (const flash of state.flashes) flash.age += dt
  state.flashes = state.flashes.filter((flash) => flash.age <= FLASH_LIFE)
  state.targetGlow = Math.max(0, state.targetGlow - dt * 0.85)
  state.farCoreGlow = Math.max(0, state.farCoreGlow - dt * 0.9)
  state.elapsed += dt
  updateCues(state, input)
}

export function heldSeconds(state: RallyState): number {
  if (!state.held) return 0
  return Math.max(0, state.elapsed - state.held.caughtAt)
}
