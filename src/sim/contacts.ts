import { degToRad, radToDeg, shortestDelta } from '../angles'
import { COURT } from '../tuning'
import { add, dot, heading, sectorIndex, COURT_HEIGHT, GUARD_RADIUS, SEATS, SHIELD_ANGLE, TILE_RADIUS, WALLS, type Point } from './court'
import type { Ball, Bank, Corner, FourCorners } from './fourCorners'

type Contact = { t: number; normal: Point; ny?: number; seat?: number; tile?: number; bank?: Bank['surface'] }

export const ballY = (ball: Ball): number => ball.y ?? COURT.ballAltitude
export const ballVy = (ball: Ball): number => ball.vy ?? 0
// Both shells are centered on the floor. Match their planar contact radii
// at the normal flight height, including clearance for the ball itself.
const guardContactRadius = Math.hypot(GUARD_RADIUS + COURT.ballRadius, COURT.ballAltitude)
const tileContactRadius = Math.hypot(TILE_RADIUS + COURT.ballRadius, COURT.ballAltitude)

function consider(contact: Contact | null, next: Contact | null): Contact | null {
  if (!next || next.t < 0) return contact
  if (!contact || next.t < contact.t) return next
  return contact
}

function sphereHit(
  ball: Ball,
  radius: number,
  seat: number,
  shield?: Corner,
): Contact | null {
  const info = SEATS[seat]!
  const center = info.center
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
  const tile = sectorIndex(delta)
  if (shield) {
    const pitch = degToRad(shield.pitch)
    const aim = degToRad(shield.aim)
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

function wallContact(ball: Ball): Contact | null {
  let contact: Contact | null = null
  for (const { a, outward, index } of WALLS) {
    const outwardSpeed = dot(ball.v, outward)
    if (outwardSpeed <= 0) continue
    const t = Math.max(0, (-COURT.ballRadius - dot(add(ball.p, a, -1), outward)) / outwardSpeed)
    contact = consider(contact, { t, normal: outward, bank: index })
  }
  return contact
}

function elevatedContact(state: FourCorners, ball: Ball, guard: boolean): Contact | null {
  let contact = wallContact(ball)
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
    if (guard && !corner.held) {
      contact = consider(contact, sphereHit(ball, guardContactRadius, seat, corner))
    }
    contact = consider(contact, sphereHit(ball, tileContactRadius, seat))
  }
  return contact
}

export function nextCornerContact(state: FourCorners, ball: Ball, guard = true): Contact | null {
  if (state.elevated) return elevatedContact(state, ball, guard)
  let contact = wallContact(ball)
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
      const tile = sectorIndex(delta)
      if (shield && Math.abs(shortestDelta(corner.aim, bearing)) > SHIELD_ANGLE / 2) continue
      contact = { t, normal: { x: normal.x / radius, z: normal.z / radius }, seat, tile: shield ? undefined : tile }
    }
  }
  return contact
}

export function reflect(ball: Ball, hit: Contact): void {
  const vy = ballVy(ball)
  const ny = hit.ny ?? 0
  const approach = ball.v.x * hit.normal.x + vy * ny + ball.v.z * hit.normal.z
  ball.v = {
    x: ball.v.x - 2 * approach * hit.normal.x,
    z: ball.v.z - 2 * approach * hit.normal.z,
  }
  ball.vy = vy - 2 * approach * ny
}

export function advance(ball: Ball, seconds: number, elevated: boolean): void {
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
