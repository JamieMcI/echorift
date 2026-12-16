import { degToRad, radToDeg, shortestDelta } from '../angles'
import { BOT_INHALE, PITCH_LIMIT_DEG, REGROW_SECONDS, CATCH_PREP_SECONDS, COURT, EYE_HEIGHT, FORTRESS, HORIZONTAL_FOV_DEG, TRAIL_SAMPLES } from '../tuning'
import { bendFlight } from './inhale'
import { launchSpeed } from './charge'
import { type CueSide, type EdgeCue } from './cue'
import {
  add, direction, heading, heldPose, irisPitch, length, localPose, protectedAim,
  sectorIndex, GUARD_RADIUS, SEATS, type Point,
} from './court'
import { advance, ballVy, ballY, nextCornerContact, reflect, threatFor } from './contacts'

// Keep the public simulation imports stable for renderers and playtests.
export { nextCornerContact, threatFor } from './contacts'
export {
  COURT_HEIGHT, GUARD_RADIUS, PERIMETER, SEATS, SHIELD_ANGLE, TILE_ANGLE, TILE_COUNT,
  TILE_RADIUS, direction, heading, irisPitch, protectedAim, tileHeading, type Point,
} from './court'

type TrailPoint = { x: number; y: number; z: number }
export type Ball = {
  id: number
  p: Point
  v: Point
  y?: number
  vy?: number
  owner: number | null
  trail: TrailPoint[]
  pulls?: number[]
}
type Held = { ball: Ball; since: number; speed: number }
export type Corner = {
  aim: number
  pitch: number
  broken: Set<number>
  brokenAt: Map<number, number>
  blockedAt: Map<number, number>
  dormantAt?: number
  held: Held | null
  alive: boolean
  preparation?: { since: number; ended?: number }
  lastReturn?: { at: number; ballId: number } & (
    { kind: 'block' } | { kind: 'release'; heldSeconds: number }
  )
}
export type MatchInput = {
  aim: number
  pitch?: number
  elevated?: boolean
  armed: boolean
  release: boolean
  grip: boolean
}

const SERVE_INTERVAL = 0.7

export const BALL_COLORS = [0xffb04e, 0x98c6ff] as const

export const BANK_LIFETIME = 0.48
export type Bank = { surface: number | 'ceiling'; p: Point; y: number; since: number; color: number }

export function createFourCorners() {
  return {
    corners: SEATS.map((seat): Corner => ({
      aim: seat.heading, pitch: 0, broken: new Set(), held: null, alive: true,
      brokenAt: new Map(), blockedAt: new Map(),
    })),
    balls: [] as Ball[],
    ballLimit: 1,
    elapsed: 0,
    nextServe: REGROW_SECONDS + .2,
    served: 0,
    winner: null as number | null,
    elevated: false,
    banks: [] as Bank[],
    impact: null as { p: Point; y: number; since: number; color: number } | null,
  }
}

export type FourCorners = ReturnType<typeof createFourCorners>

function verticalHalfDeg(): number {
  const halfHorizontal = degToRad(HORIZONTAL_FOV_DEG / 2)
  return radToDeg(Math.atan(Math.tan(halfHorizontal) / (9 / 16)))
}

export function cornerCue(state: FourCorners, aim: number, pitchDeg = 0): EdgeCue | undefined {
  const threat = threatFor(state, 0)
  if (!threat || threat.hit.t > 2.6) return
  const seat = SEATS[0]!
  const offset = add(threat.ball.p, seat.center, -1)
  const delta = shortestDelta(aim, heading(offset))
  const halfHorizontal = HORIZONTAL_FOV_DEG / 2
  let side: CueSide = delta < 0 ? 'left' : 'right'
  let marginDeg = Math.abs(delta) - halfHorizontal
  if (state.elevated || pitchDeg < -PITCH_LIMIT_DEG) {
    const rise = ballY(threat.ball) - EYE_HEIGHT
    // Project into camera space. Near the crown a large bearing change
    // can still leave a high ball in the middle of the screen.
    const pitch = degToRad(pitchDeg)
    const across = length(offset)*Math.sin(degToRad(delta))
    const along = length(offset)*Math.cos(degToRad(delta))
    const depth = along*Math.cos(pitch)+rise*Math.sin(pitch)
    const up = rise*Math.cos(pitch)-along*Math.sin(pitch)
    const pitchDelta = radToDeg(Math.atan2(up,Math.max(0,depth)))
    const yawOut = radToDeg(Math.atan2(Math.abs(across),Math.max(0,depth))) - halfHorizontal
    const pitchOut = Math.abs(pitchDelta) - verticalHalfDeg()
    if (yawOut <= 0 && pitchOut <= 0) return
    const vertical = pitchDelta > 0 ? 'top' : 'bottom'
    const horizontal = delta < 0 ? 'left' : 'right'
    if (yawOut > 0 && pitchOut > 0) side = `${vertical}-${horizontal}` as CueSide
    else if (pitchOut > yawOut) side = vertical
    else side = horizontal
    marginDeg = Math.max(yawOut, pitchOut)
  }
  if (marginDeg <= 0) return
  return { side, time: threat.hit.t, marginDeg,
    ballId: String(threat.ball.id), color: BALL_COLORS[threat.ball.id % 2]! }
}

export function releaseCorner(state: FourCorners, seat: number): void {
  const corner = state.corners[seat]!
  const held = corner.held
  if (!held) return
  const { p, y, forward, horizontal, vertical } = heldPose(seat, corner, state.elevated)
  const speed = launchSpeed(held.speed, state.elapsed - held.since)
  held.ball.p = p
  held.ball.y = y
  held.ball.v = add({ x: 0, z: 0 }, forward, speed * horizontal)
  held.ball.vy = speed * vertical
  held.ball.owner = seat
  held.ball.trail = []
  corner.lastReturn = { kind: 'release', at: state.elapsed, ballId: held.ball.id, heldSeconds: state.elapsed - held.since }
  state.balls.push(held.ball)
  corner.held = null
}

function serve(state: FourCorners): void {
  const seats = SEATS.filter((_, index) => state.corners[index]!.alive)
  const target = seats[state.served % seats.length]!
  const origin = { x: state.served % 2 === 0 ? -1 : 1, z: 0 }
  const velocity = direction(heading(add(target.center, origin, -1)))
  state.balls.push({
    id: state.served++, p: origin, v: add({ x: 0, z: 0 }, velocity, FORTRESS.practiceSpeed),
    y: COURT.ballAltitude, vy: 0, owner: null, trail: [],
  })
}

// Rotate the opportunity among surviving bots. Track one free ball for the
// duration of a gesture. An imminent save always takes priority.
function distantAttempt(state: FourCorners) {
  const age = state.elapsed-BOT_INHALE.first
  if (age < 0 || age % BOT_INHALE.interval >= BOT_INHALE.duration) return
  const turn = Math.floor(age/BOT_INHALE.interval)
  const seats = [2,1,3].filter(i => state.corners[i].alive)
  const seat = seats[turn % seats.length]
  if (seat === undefined || state.corners[seat].held) return
  if (!state.balls.length) return
  const ball = state.balls[turn % state.balls.length]
  const offset = add(ball.p,SEATS[seat].center,-1)
  const distance = length(offset)
  if (distance < GUARD_RADIUS+1) return
  const pitch = radToDeg(Math.atan2(ballY(ball)-COURT.ballAltitude,distance))
  return { seat, aim: heading(offset), pitch: irisPitch(pitch,state.elevated,false) }
}

function steerBots(state: FourCorners, dt: number, preparing: boolean[]) {
  const attempt = distantAttempt(state)
  for (let seat = 1; seat < SEATS.length; seat++) {
    const corner = state.corners[seat]!
    if (!corner.alive) continue
    const threat = threatFor(state, seat)
    let desired = corner.aim
    let pitch = 0
    if (corner.held) {
      const rivals = state.corners.map((c, i) => ({ c, i }))
        .filter(({ c, i }) => c.alive && i !== seat)
        .sort((a, b) => b.c.broken.size - a.c.broken.size)
      // The catch roll uses ball id + seat. Sharing that index never throws a caught orb at Blue.
      const target = SEATS[rivals[(corner.held.ball.id + seat + 1) % rivals.length]!.i]!
      desired = heading(add(target.center, SEATS[seat]!.center, -1))
      if (state.elapsed - corner.held.since > 1 || (threat && threat.hit.t < 0.45)) releaseCorner(state, seat)
    } else if (threat && threat.hit.t < 0.8 + seat * 0.08) {
      desired = heading(threat.hit.normal) + 5 * Math.sin(threat.ball.id * 2 + seat)
      preparing[seat] = (threat.ball.id + seat) % 3 !== 0
    } else if (attempt?.seat === seat) {
      desired = attempt.aim
      pitch = attempt.pitch
      preparing[seat] = true
    }
    corner.pitch = state.elevated ? corner.pitch+Math.max(-70*dt,Math.min(70*dt,pitch-corner.pitch)) : 0
    const delta = shortestDelta(corner.aim, protectedAim(seat, desired))
    corner.aim = protectedAim(seat, corner.aim + Math.max(-110 * dt, Math.min(110 * dt, delta)))
  }
}

export function stepFourCorners(state: FourCorners, dt: number, input: MatchInput): void {
  if (state.winner !== null) return
  const start = state.elapsed
  state.elapsed += dt
  while (state.banks.length && state.elapsed - state.banks[0].since >= BANK_LIFETIME) {
    state.banks.shift()
  }
  state.elevated = input.elevated ?? state.elevated
  const local = state.corners[0]!
  const pose = localPose(input.aim, input.pitch ?? 0, state.elevated, !!local.held)
  local.pitch = pose.pitch
  local.aim = pose.aim
  if (!state.elevated) {
    for (const ball of state.balls) {
      ball.y = COURT.ballAltitude
      ball.vy = 0
    }
  }
  if (input.release && input.grip && local.alive) releaseCorner(state, 0)
  const preparing = [input.armed && input.grip]
  steerBots(state, dt, preparing)
  // Every seat needs an uninterrupted press. Record a lift even when the
  // next press arrives in the same frame, so readiness cannot carry over.
  state.corners.forEach((corner, seat) => {
    const prep = corner.preparation
    if (corner.alive && !corner.held && preparing[seat]) {
      if (!prep || prep.ended !== undefined || (seat === 0 && input.release)) {
        corner.preparation = { since: start }
      }
    } else if (prep && prep.ended === undefined) {
      prep.ended = start
    }
  })
  const live = state.balls.length + state.corners.filter((corner) => corner.held).length
  if (live < state.ballLimit && state.elapsed >= state.nextServe) {
    serve(state)
    state.nextServe = state.elapsed + SERVE_INTERVAL
  }
  const moving = state.balls
  state.balls = []
  for (const ball of moving) {
    ball.trail = [...ball.trail.slice(1 - TRAIL_SAMPLES), { x: ball.p.x, y: ballY(ball), z: ball.p.z }]
    bendFlight(state,ball,SEATS,GUARD_RADIUS,dt)
    let remaining = dt
    let consumed = false
    for (let bounce = 0; bounce < 8 && remaining > 1e-6; bounce++) {
      const hit = nextCornerContact(state, ball)
      if (!hit || hit.t > remaining) {
        advance(ball, remaining, state.elevated)
        break
      }
      advance(ball, hit.t, state.elevated)
      remaining -= hit.t
      const corner = hit.seat === undefined ? undefined : state.corners[hit.seat]!
      state.impact = { p: ball.p, y: ballY(ball), since: state.elapsed, color: BALL_COLORS[ball.id % 2]! }
      if (hit.bank !== undefined) state.banks.push({ ...state.impact, surface: hit.bank })
      if (corner && hit.tile === undefined) {
        ball.owner = hit.seat!
        // Test the swept contact instant, even if the rim connects later in this tick.
        const prep = corner.preparation
        const contactTime = state.elapsed - remaining
        if (prep && prep.ended === undefined && contactTime + 1e-9 >= prep.since + CATCH_PREP_SECONDS) {
          corner.preparation = undefined
          corner.held = { ball, since: state.elapsed, speed: Math.hypot(ball.v.x, ballVy(ball), ball.v.z) }
          consumed = true
          break
        }
        const angle = shortestDelta(SEATS[hit.seat!].heading, heading(hit.normal))
        const sector = sectorIndex(angle)
        corner.blockedAt.set(sector, state.elapsed)
        corner.lastReturn = { kind: 'block', at: state.elapsed, ballId: ball.id }
      }
      if (corner && hit.tile !== undefined) {
        if (corner.broken.has(hit.tile)) {
          if (corner.held) releaseCorner(state, hit.seat!)
          corner.alive = false
          corner.dormantAt = state.elapsed
          consumed = true
          const remainingSeats = state.corners.flatMap((c, i) => c.alive ? [i] : [])
          if (remainingSeats.length === 1) state.winner = remainingSeats[0]!
          break
        }
        corner.broken.add(hit.tile)
        corner.brokenAt.set(hit.tile, state.elapsed)
      }
      reflect(ball, hit)
      advance(ball, 1e-4, state.elevated)
    }
    if (!consumed) state.balls.push(ball)
    if (state.winner !== null) return
  }
}
