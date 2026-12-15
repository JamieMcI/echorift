import { degToRad, radToDeg, shortestDelta } from '../angles'
import { COURT, FORTRESS, HORIZONTAL_FOV_DEG } from '../tuning'
import { launchSpeed } from './charge'
import type { EdgeCue } from './rally'

export type Point = { x: number; z: number }
type Ball = { id: number; p: Point; v: Point; owner: number | null; trail: Point[] }
type Held = { ball: Ball; since: number; speed: number }
type Corner = { aim: number; broken: Set<number>; held: Held | null; alive: boolean }
export type MatchInput = { aim: number; armed: boolean; release: boolean; grip: boolean }

const HALF = 12
const CUT = 8
const INSET = HALF - CUT
export const COURT_HEIGHT = 5
export const TILE_ANGLE = 20
export const TILE_COUNT = 9
export const SHIELD_ANGLE = COURT.shieldWidthDeg
const SHELL = Math.sqrt(FORTRESS.glass ** 2 - COURT.ballAltitude ** 2)
export const TILE_RADIUS = SHELL
export const GUARD_RADIUS = SHELL + (FORTRESS.shield - FORTRESS.glass)
const SERVE_INTERVAL = 0.7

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
  return { a, outward: { x: tangent.z / span, z: -tangent.x / span } }
})

export function protectedAim(seat: number, worldHeading: number): number {
  const forward = SEATS[seat]!.heading
  const delta = shortestDelta(forward, worldHeading)
  return forward + Math.max(-80, Math.min(80, delta))
}

export const tileHeading = (seat: number, tile: number): number =>
  SEATS[seat]!.heading + (tile - (TILE_COUNT - 1) / 2) * TILE_ANGLE

export const BALL_COLORS = [0xffb04e, 0x98c6ff] as const

export function createFourCorners() {
  return {
    corners: SEATS.map((seat): Corner => ({ aim: seat.heading, broken: new Set(), held: null, alive: true })),
    balls: [] as Ball[],
    ballLimit: 1,
    elapsed: 0,
    nextServe: SERVE_INTERVAL,
    served: 0,
    winner: null as number | null,
    impact: null as { p: Point; since: number; color: number } | null,
  }
}

export type FourCorners = ReturnType<typeof createFourCorners>

type Contact = { t: number; normal: Point; seat?: number; tile?: number }

export function nextCornerContact(state: FourCorners, ball: Ball, guard = true): Contact | null {
  let contact: Contact | null = null
  for (const { a, outward } of WALLS) {
    const outwardSpeed = dot(ball.v, outward)
    if (outwardSpeed <= 0) continue
    const t = Math.max(0, (-COURT.ballRadius - dot(add(ball.p, a, -1), outward)) / outwardSpeed)
    if (!contact || t < contact.t) contact = { t, normal: outward }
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

export function threatFor(state: FourCorners, seat: number) {
  let threat: { ball: Ball; hit: Contact } | undefined
  for (const ball of state.balls) {
    const hit = nextCornerContact(state, ball, false)
    if (hit?.seat === seat && (!threat || hit.t < threat.hit.t)) threat = { ball, hit }
  }
  return threat
}

export function cornerCue(state: FourCorners, aim: number): EdgeCue | undefined {
  const threat = threatFor(state, 0)
  if (!threat || threat.hit.t > 2.6) return
  const delta = shortestDelta(aim, heading(add(threat.ball.p, SEATS[0]!.center, -1)))
  const marginDeg = Math.abs(delta) - HORIZONTAL_FOV_DEG / 2
  if (marginDeg <= 0) return
  return { side: delta < 0 ? 'left' : 'right', time: threat.hit.t, marginDeg,
    ballId: String(threat.ball.id), color: BALL_COLORS[threat.ball.id % 2]! }
}

export function releaseCorner(state: FourCorners, seat: number): void {
  const corner = state.corners[seat]!
  const held = corner.held
  if (!held) return
  const forward = direction(corner.aim)
  const speed = launchSpeed(held.speed, state.elapsed - held.since)
  held.ball.p = add(SEATS[seat]!.center, forward, GUARD_RADIUS + FORTRESS.orbClearance)
  held.ball.v = add({ x: 0, z: 0 }, forward, speed)
  held.ball.owner = seat
  held.ball.trail = []
  state.balls.push(held.ball)
  corner.held = null
}

function serve(state: FourCorners): void {
  const seats = SEATS.filter((_, index) => state.corners[index]!.alive)
  const target = seats[state.served % seats.length]!
  const origin = { x: state.served % 2 === 0 ? -1 : 1, z: 0 }
  const velocity = direction(heading(add(target.center, origin, -1)))
  state.balls.push({ id: state.served++, p: origin, v: add({ x: 0, z: 0 }, velocity, FORTRESS.practiceSpeed),
    owner: null, trail: [] })
}

export function stepFourCorners(state: FourCorners, dt: number, input: MatchInput): void {
  if (state.winner !== null) return
  state.elapsed += dt
  const local = state.corners[0]!
  local.aim = protectedAim(0, SEATS[0]!.heading + input.aim)
  if (input.release && input.grip && local.alive) releaseCorner(state, 0)
  const armed = [input.armed]
  for (let seat = 1; seat < SEATS.length; seat++) {
    const corner = state.corners[seat]!
    if (!corner.alive) continue
    const threat = threatFor(state, seat)
    let desired = corner.aim
    if (corner.held) {
      const rivals = state.corners.map((c, i) => ({ c, i }))
        .filter(({ c, i }) => c.alive && i !== seat)
        .sort((a, b) => b.c.broken.size - a.c.broken.size)
      const target = SEATS[rivals[(corner.held.ball.id + seat) % rivals.length]!.i]!
      desired = heading(add(target.center, SEATS[seat]!.center, -1))
      if (state.elapsed - corner.held.since > 1 || (threat && threat.hit.t < 0.45)) releaseCorner(state, seat)
    } else if (threat && threat.hit.t < 0.8 + seat * 0.08) {
      desired = heading(threat.hit.normal) + 5 * Math.sin(threat.ball.id * 2 + seat)
      armed[seat] = (threat.ball.id + seat) % 3 !== 0
    }
    const delta = shortestDelta(corner.aim, protectedAim(seat, desired))
    corner.aim = protectedAim(seat, corner.aim + Math.max(-110 * dt, Math.min(110 * dt, delta)))
  }
  const live = state.balls.length + state.corners.filter((corner) => corner.held).length
  if (live < state.ballLimit && state.elapsed >= state.nextServe) {
    serve(state)
    state.nextServe = state.elapsed + SERVE_INTERVAL
  }
  const moving = state.balls
  state.balls = []
  for (const ball of moving) {
    ball.trail = [...ball.trail.slice(-11), ball.p]
    let remaining = dt
    let consumed = false
    for (let bounce = 0; bounce < 8 && remaining > 1e-6; bounce++) {
      const hit = nextCornerContact(state, ball)
      if (!hit || hit.t > remaining) {
        ball.p = add(ball.p, ball.v, remaining)
        break
      }
      ball.p = add(ball.p, ball.v, hit.t)
      remaining -= hit.t
      const corner = hit.seat === undefined ? undefined : state.corners[hit.seat]!
      state.impact = { p: ball.p, since: state.elapsed, color: BALL_COLORS[ball.id % 2]! }
      if (corner && hit.tile === undefined) {
        ball.owner = hit.seat!
        if (armed[hit.seat!]) {
          corner.held = { ball, since: state.elapsed, speed: length(ball.v) }
          consumed = true
          break
        }
      }
      if (corner && hit.tile !== undefined) {
        if (corner.broken.has(hit.tile)) {
          if (corner.held) releaseCorner(state, hit.seat!)
          corner.alive = false
          consumed = true
          const remainingSeats = state.corners.flatMap((c, i) => c.alive ? [i] : [])
          if (remainingSeats.length === 1) state.winner = remainingSeats[0]!
          break
        }
        corner.broken.add(hit.tile)
      }
      ball.v = add(ball.v, hit.normal, -2 * dot(ball.v, hit.normal))
      ball.p = add(ball.p, ball.v, 1e-6)
    }
    if (!consumed) state.balls.push(ball)
    if (state.winner !== null) return
  }
}
