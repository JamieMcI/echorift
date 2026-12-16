import { degToRad, radToDeg, shortestDelta } from '../angles'
import { BOT_INHALE, CROWN, PITCH_LIMIT_DEG, REGROW_SECONDS, CATCH_PREP_SECONDS, COURT, EYE_HEIGHT, FORTRESS, HORIZONTAL_FOV_DEG, TRAIL_SAMPLES } from '../tuning'
import { bendFlight } from './inhale'
import { launchSpeed } from './charge'
import { type CueSide, type EdgeCue } from './cue'

export type Point = { x: number; z: number }
type TrailPoint = { x: number; y: number; z: number }
type Ball = {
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
type Corner = {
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

const HALF = 18
const CUT = 12
const INSET = HALF - CUT
export const COURT_HEIGHT = 8
export const TILE_ANGLE = 20
export const TILE_COUNT = 9
export const SHIELD_ANGLE = COURT.shieldWidthDeg
const SHELL = Math.sqrt(FORTRESS.glass ** 2 - COURT.ballAltitude ** 2)
export const TILE_RADIUS = SHELL
export const GUARD_RADIUS = SHELL + (FORTRESS.shield - FORTRESS.glass)
const SERVE_INTERVAL = 0.7

// A cupped ball must have room for its full radius, even at the lowest aim.
const heldFloorDeg = radToDeg(Math.asin((COURT.ballRadius+.015-COURT.ballAltitude) /
  (GUARD_RADIUS+FORTRESS.orbClearance)))

export function irisPitch(pitch: number, elevated: boolean, holding: boolean) {
  if (!elevated) return 0
  return Math.min(CROWN.reach,Math.max(holding ? heldFloorDeg : -CROWN.down,pitch))
}

export const PERIMETER: Point[] = [
  { x: -INSET, z: -HALF }, { x: INSET, z: -HALF },
  { x: HALF, z: -INSET }, { x: HALF, z: INSET },
  { x: INSET, z: HALF }, { x: -INSET, z: HALF },
  { x: -HALF, z: INSET }, { x: -HALF, z: -INSET },
]

const add = (a: Point, b: Point, scale = 1): Point => ({ x: a.x + b.x * scale, z: a.z + b.z * scale })
const dot = (a: Point, b: Point): number => a.x * b.x + a.z * b.z
const length = (p: Point): number => Math.hypot(p.x, p.z)
export const heading = (p: Point): number => radToDeg(Math.atan2(p.x, -p.z))
export const direction = (degrees: number): Point => ({
  x: Math.sin(degToRad(degrees)), z: -Math.cos(degToRad(degrees)),
})

export const SEATS = [
  { name: 'Blue', color: 0x77c9ff, controller: 'local' },
  { name: 'Jade', color: 0x56d4ab, controller: 'bot' },
  { name: 'Amber', color: 0xf9b45e, controller: 'bot' },
  { name: 'Violet', color: 0xd1a2fa, controller: 'bot' },
].map((seat, i) => {
  const wall = 3 + i * 2
  const a = PERIMETER[wall % 8]!
  const b = PERIMETER[(wall + 1) % 8]!
  const center = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
  return { ...seat, center, heading: heading(add({ x: 0, z: 0 }, center, -1)) }
})

const WALLS = PERIMETER.map((a, i) => {
  const b = PERIMETER[(i + 1) % PERIMETER.length]!
  const tangent = add(b, a, -1)
  const span = length(tangent)
  return { a, index: i, outward: { x: tangent.z / span, z: -tangent.x / span } }
})

export function protectedAim(seat: number, worldHeading: number, heldPitch = 0): number {
  const forward = SEATS[seat]!.heading
  const delta = shortestDelta(forward, worldHeading)
  // Near the crown the horizontal orbit shrinks. Keep a cupped orb
  // inside the wall behind the seed, including at the two yaw stops.
  const span = (GUARD_RADIUS+FORTRESS.orbClearance)*Math.cos(degToRad(heldPitch))
  const limit = Math.min(90-SHIELD_ANGLE/2,radToDeg(Math.acos(Math.min(1,(COURT.ballRadius+.015)/span))))
  return forward + Math.max(-limit, Math.min(limit, delta))
}

export const tileHeading = (seat: number, tile: number): number =>
  SEATS[seat]!.heading + (tile - (TILE_COUNT - 1) / 2) * TILE_ANGLE

export const BALL_COLORS = [0xffb04e, 0x98c6ff] as const

export const BANK_LIFETIME = 0.48
type Bank = { surface: number | 'ceiling'; p: Point; y: number; since: number; color: number }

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

type Contact = { t: number; normal: Point; ny?: number; seat?: number; tile?: number; bank?: Bank['surface'] }

const ballY = (ball: Ball): number => ball.y ?? COURT.ballAltitude
const ballVy = (ball: Ball): number => ball.vy ?? 0
const CENTER_SPHERE = (horizontal: number): number => Math.hypot(horizontal + COURT.ballRadius, COURT.ballAltitude)

function consider(contact: Contact | null, next: Contact | null): Contact | null {
  if (!next || next.t < 0) return contact
  if (!contact || next.t < contact.t) return next
  return contact
}

function sphereHit(
  ball: Ball,
  center: Point,
  radius: number,
  seat: number,
  shield: boolean,
): Contact | null {
  const info = SEATS[seat]!
  const relx = ball.p.x - center.x
  const rely = ballY(ball)
  const relz = ball.p.z - center.z
  const vx = ball.v.x
  const vy = ballVy(ball)
  const vz = ball.v.z
  const speedSq = vx * vx + vy * vy + vz * vz
  const approach = relx * vx + rely * vy + relz * vz
  const discriminant = approach ** 2 - speedSq * (relx * relx + rely * rely + relz * relz - radius ** 2)
  if (approach >= 0 || discriminant < 0 || !speedSq) return null
  const t = (-approach - Math.sqrt(discriminant)) / speedSq
  if (t < 0) return null
  const nx = relx + vx * t
  const ny = rely + vy * t
  const nz = relz + vz * t
  const scale = Math.hypot(nx, ny, nz) || 1
  const bearing = heading({ x: nx, z: nz })
  const delta = shortestDelta(info.heading, bearing)
  if (Math.abs(delta) > 90) return null
  const tile = Math.min(TILE_COUNT - 1, Math.floor((delta + 90) / TILE_ANGLE))
  if (shield) {
    const pitch = degToRad(statePitch(seat))
    const aim = degToRad(stateAim(seat))
    const ax = Math.sin(aim) * Math.cos(pitch) * GUARD_RADIUS
    const ay = COURT.ballAltitude + Math.sin(pitch) * GUARD_RADIUS
    const az = -Math.cos(aim) * Math.cos(pitch) * GUARD_RADIUS
    const aimScale = Math.hypot(ax, ay, az) || 1
    const aligned = (ax * nx + ay * ny + az * nz) / (aimScale * scale)
    if (radToDeg(Math.acos(Math.min(1, Math.max(-1, aligned)))) > SHIELD_ANGLE / 2) return null
    return { t, normal: { x: nx / scale, z: nz / scale }, ny: ny / scale, seat }
  }
  return { t, normal: { x: nx / scale, z: nz / scale }, ny: ny / scale, seat, tile }
}

let active: FourCorners | null = null
const stateAim = (seat: number): number => active!.corners[seat]!.aim
const statePitch = (seat: number): number => active!.corners[seat]!.pitch

function elevatedContact(state: FourCorners, ball: Ball, guard: boolean): Contact | null {
  active = state
  let contact: Contact | null = null
  for (const { a, outward, index } of WALLS) {
    const outwardSpeed = dot(ball.v, outward)
    if (outwardSpeed <= 0) continue
    const t = Math.max(0, (-COURT.ballRadius - dot(add(ball.p, a, -1), outward)) / outwardSpeed)
    contact = consider(contact, { t, normal: outward, bank: index })
  }
  const y = ballY(ball)
  const vy = ballVy(ball)
  if (vy > 1e-8) {
    contact = consider(contact, {
      t: (COURT_HEIGHT - COURT.ballRadius - y) / vy,
      normal: { x: 0, z: 0 },
      ny: -1,
      bank: 'ceiling',
    })
  } else if (vy < -1e-8) {
    contact = consider(contact, {
      t: (COURT.ballRadius - y) / vy,
      normal: { x: 0, z: 0 },
      ny: 1,
    })
  }
  for (const [seat, corner] of state.corners.entries()) {
    if (!corner.alive) continue
    const info = SEATS[seat]!
    if (guard && !corner.held) {
      contact = consider(contact, sphereHit(ball, info.center, CENTER_SPHERE(GUARD_RADIUS), seat, true))
    }
    contact = consider(contact, sphereHit(ball, info.center, CENTER_SPHERE(TILE_RADIUS), seat, false))
  }
  return contact
}

export function nextCornerContact(state: FourCorners, ball: Ball, guard = true): Contact | null {
  if (state.elevated) return elevatedContact(state, ball, guard)
  let contact: Contact | null = null
  for (const { a, outward, index } of WALLS) {
    const outwardSpeed = dot(ball.v, outward)
    if (outwardSpeed <= 0) continue
    const t = Math.max(0, (-COURT.ballRadius - dot(add(ball.p, a, -1), outward)) / outwardSpeed)
    if (!contact || t < contact.t) contact = { t, normal: outward, bank: index }
  }
  for (const [seat, corner] of state.corners.entries()) {
    if (!corner.alive) continue
    const info = SEATS[seat]!
    for (const shield of [true, false]) {
      if (shield && (!guard || corner.held)) continue
      const radius = (shield ? GUARD_RADIUS : TILE_RADIUS) + COURT.ballRadius
      const relative = add(ball.p, info.center, -1)
      const speedSq = dot(ball.v, ball.v)
      const approach = dot(relative, ball.v)
      const discriminant = approach ** 2 - speedSq * (dot(relative, relative) - radius ** 2)
      if (approach >= 0 || discriminant < 0 || !speedSq) continue
      const t = (-approach - Math.sqrt(discriminant)) / speedSq
      if (t < 0 || (contact && t >= contact.t)) continue
      const normal = add(relative, ball.v, t)
      const bearing = heading(normal)
      const delta = shortestDelta(info.heading, bearing)
      if (Math.abs(delta) > 90) continue
      const tile = Math.min(TILE_COUNT - 1, Math.floor((delta + 90) / TILE_ANGLE))
      if (shield && Math.abs(shortestDelta(corner.aim, bearing)) > SHIELD_ANGLE / 2) continue
      contact = { t, normal: { x: normal.x / radius, z: normal.z / radius }, seat, tile: shield ? undefined : tile }
    }
  }
  return contact
}

function reflect(ball: Ball, hit: Contact): void {
  const vy = ballVy(ball)
  const ny = hit.ny ?? 0
  const approach = ball.v.x * hit.normal.x + vy * ny + ball.v.z * hit.normal.z
  ball.v = {
    x: ball.v.x - 2 * approach * hit.normal.x,
    z: ball.v.z - 2 * approach * hit.normal.z,
  }
  ball.vy = vy - 2 * approach * ny
}

function advance(ball: Ball, seconds: number, elevated: boolean): void {
  ball.p = add(ball.p, ball.v, seconds)
  if (elevated) ball.y = ballY(ball) + ballVy(ball) * seconds
}

function afterBank(state: FourCorners, ball: Ball): Contact | null {
  const first = nextCornerContact(state, ball, false)
  if (!first || first.seat !== undefined) return first
  const ghost: Ball = {
    ...ball,
    p: { ...ball.p },
    v: { ...ball.v },
    y: ballY(ball),
    vy: ballVy(ball),
    trail: [],
  }
  advance(ghost, first.t, true)
  reflect(ghost, first)
  const speed = Math.hypot(ghost.v.x, ghost.vy ?? 0, ghost.v.z)
  if (!speed) return null
  const step = 0.02
  advance(ghost, step / speed, true)
  const next = nextCornerContact(state, ghost, false)
  if (!next) return null
  return { ...next, t: first.t + next.t + step / speed }
}

export function threatFor(state: FourCorners, seat: number) {
  let threat: { ball: Ball; hit: Contact } | undefined
  for (const ball of state.balls) {
    const hit = afterBank(state, ball)
    if (hit?.seat === seat && (!threat || hit.t < threat.hit.t)) threat = { ball, hit }
  }
  return threat
}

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
  const forward = direction(corner.aim)
  const speed = launchSpeed(held.speed, state.elapsed - held.since)
  const pitch = state.elevated ? degToRad(corner.pitch) : 0
  const distance = GUARD_RADIUS + FORTRESS.orbClearance
  held.ball.p = add(SEATS[seat]!.center, forward, distance * Math.cos(pitch))
  held.ball.y = COURT.ballAltitude + distance * Math.sin(pitch)
  held.ball.v = add({ x: 0, z: 0 }, forward, speed * Math.cos(pitch))
  held.ball.vy = speed * Math.sin(pitch)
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
  const ball = state.balls[turn % state.balls.length]
  if (!ball) return
  const offset = add(ball.p,SEATS[seat].center,-1)
  const distance = length(offset)
  if (distance < GUARD_RADIUS+1) return
  const pitch = radToDeg(Math.atan2(ballY(ball)-COURT.ballAltitude,distance))
  return { seat, aim: heading(offset), pitch: irisPitch(pitch,state.elevated,false) }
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
  local.pitch = irisPitch(input.pitch ?? 0,state.elevated,!!local.held)
  local.aim = protectedAim(0, SEATS[0]!.heading + input.aim, local.held ? local.pitch : 0)
  if (!state.elevated) {
    for (const ball of state.balls) {
      ball.y = COURT.ballAltitude
      ball.vy = 0
    }
  }
  if (input.release && input.grip && local.alive) releaseCorner(state, 0)
  const preparing = [input.armed && input.grip]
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
        const sector = Math.max(0, Math.min(TILE_COUNT-1, Math.floor((angle+90)/TILE_ANGLE)))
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
