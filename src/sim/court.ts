import { radToDeg, wrapDegrees } from '../angles'
import { COURT, FORTRESS } from '../tuning'

export type BallBody = {
  x: number
  z: number
  vx: number
  vz: number
  y?: number
  vy?: number
}

export type WallId = 'left' | 'right' | 'near' | 'far'

export type FaceId = WallId | 'floor' | 'ceiling'

export type SurfaceId = FaceId | 'target' | 'shield' | 'near-tile' | 'far-plate' | 'core'

export type Contact =
  | { kind: 'wall'; t: number; surface: FaceId }
  | { kind: 'corner'; t: number; surfaces: FaceId[] }
  | { kind: 'shield'; t: number; x: number; y: number; z: number }

const SIMULTANEOUS = 1e-3

export function courtLimits() {
  const { halfWidth, nearZ, farZ, ballRadius } = COURT
  return {
    left: -halfWidth + ballRadius,
    right: halfWidth - ballRadius,
    near: nearZ - ballRadius,
    far: farZ + ballRadius,
  }
}

/** Heading of a point around the player. 0 looks down negative Z. */
export function headingOf(x: number, z: number): number {
  return wrapDegrees(radToDeg(Math.atan2(x, -z)))
}

export function shieldAligned(x: number, z: number, aimHeadingDeg: number): boolean {
  const delta = wrapDegrees(headingOf(x, z) - aimHeadingDeg)
  const turn = delta > 180 ? delta - 360 : delta
  return Math.abs(turn) <= COURT.shieldWidthDeg / 2
}

export function ballHeight(ball: BallBody): number {
  return ball.y ?? 0
}

export function ballClimb(ball: BallBody): number {
  return ball.vy ?? 0
}

function wallCandidates(ball: BallBody, timeLeft: number, elevated: boolean): { t: number; surface: FaceId }[] {
  const limits = courtLimits()
  const hits: { t: number; surface: FaceId }[] = []
  const consider = (t: number, surface: FaceId) => {
    if (t > 1e-8 && t <= timeLeft + 1e-8) hits.push({ t, surface })
  }
  if (ball.vx > 1e-8) consider((limits.right - ball.x) / ball.vx, 'right')
  else if (ball.vx < -1e-8) consider((limits.left - ball.x) / ball.vx, 'left')
  if (ball.vz > 1e-8) consider((limits.near - ball.z) / ball.vz, 'near')
  else if (ball.vz < -1e-8) consider((limits.far - ball.z) / ball.vz, 'far')
  if (elevated) {
    const vy = ballClimb(ball)
    const floor = COURT.ballRadius
    const ceiling = FORTRESS.ceiling - COURT.ballRadius
    if (vy > 1e-8) consider((ceiling - ballHeight(ball)) / vy, 'ceiling')
    else if (vy < -1e-8) consider((floor - ballHeight(ball)) / vy, 'floor')
  }
  hits.sort((a, b) => a.t - b.t)
  return hits
}

export type PointHit = { t: number; x: number; y: number; z: number }

/** Earliest crossing of a sphere while the ball is still moving toward its center. */
export function inboundSphere(
  ball: BallBody,
  timeLeft: number,
  center: { x: number; y: number; z: number },
  radius: number,
): PointHit | null {
  const ox = ball.x - center.x
  const oy = ballHeight(ball) - center.y
  const oz = ball.z - center.z
  const vy = ballClimb(ball)
  const a = ball.vx * ball.vx + vy * vy + ball.vz * ball.vz
  if (a < 1e-8) return null
  const b = 2 * (ox * ball.vx + oy * vy + oz * ball.vz)
  const c = ox * ox + oy * oy + oz * oz - radius * radius
  const disc = b * b - 4 * a * c
  if (disc < 0) return null
  const root = Math.sqrt(disc)
  let best: PointHit | null = null
  for (const t of [(-b - root) / (2 * a), (-b + root) / (2 * a)]) {
    if (t <= 1e-8 || t > timeLeft + 1e-8) continue
    const x = ball.x + ball.vx * t
    const y = ballHeight(ball) + vy * t
    const z = ball.z + ball.vz * t
    const inward = (x - center.x) * ball.vx + (y - center.y) * vy + (z - center.z) * ball.vz < 0
    if (!inward) continue
    if (!best || t < best.t) best = { t, x, y, z }
  }
  return best
}

function cornerContact(walls: { t: number; surface: FaceId }[]): Contact | null {
  if (walls.length === 0) return null
  const cluster = walls.filter((hit) => hit.t - walls[0]!.t <= SIMULTANEOUS)
  if (cluster.length >= 2) {
    return { kind: 'corner', t: cluster[0]!.t, surfaces: cluster.map((hit) => hit.surface) }
  }
  return { kind: 'wall', t: walls[0]!.t, surface: walls[0]!.surface }
}

/** Earliest wall, corner, or inward shield crossing within `timeLeft`. */
export function nextContact(ball: BallBody, timeLeft: number, elevated = false): Contact | null {
  const walls = wallCandidates(ball, timeLeft, elevated)
  const shield = inboundSphere(ball, timeLeft, { x: 0, y: 0, z: 0 }, COURT.shieldRadius)
  const wall = cornerContact(walls)
  if (shield && (!wall || shield.t <= wall.t)) {
    return { kind: 'shield', t: shield.t, x: shield.x, y: shield.y, z: shield.z }
  }
  return wall
}

export function advance(ball: BallBody, seconds: number): void {
  ball.x += ball.vx * seconds
  ball.z += ball.vz * seconds
  if (ball.y !== undefined || ball.vy) ball.y = ballHeight(ball) + ballClimb(ball) * seconds
}

export function reflectWall(ball: BallBody, surface: FaceId): void {
  if (surface === 'left' || surface === 'right') ball.vx = -ball.vx
  else if (surface === 'floor' || surface === 'ceiling') ball.vy = -ballClimb(ball)
  else ball.vz = -ball.vz
}

export function reflectCorner(ball: BallBody): void {
  ball.vx = -ball.vx
  ball.vz = -ball.vz
}

/** Reverse each contacted axis once, including floor and ceiling. */
export function reflectFaces(ball: BallBody, faces: readonly FaceId[]): void {
  let flipX = false
  let flipY = false
  let flipZ = false
  for (const face of faces) {
    if (face === 'left' || face === 'right') flipX = true
    else if (face === 'floor' || face === 'ceiling') flipY = true
    else flipZ = true
  }
  if (flipX) ball.vx = -ball.vx
  if (flipY) ball.vy = -ballClimb(ball)
  if (flipZ) ball.vz = -ball.vz
}

/** Bounce off the defensive shell. Flat flight reflects in the horizontal plane. */
export function reflectShield(ball: BallBody, elevated = false): void {
  const y = elevated ? ballHeight(ball) : 0
  const length = Math.hypot(ball.x, y, ball.z) || 1
  const nx = ball.x / length
  const ny = y / length
  const nz = ball.z / length
  const vy = ballClimb(ball)
  const dot = ball.vx * nx + vy * ny + ball.vz * nz
  ball.vx -= 2 * dot * nx
  if (elevated) ball.vy = vy - 2 * dot * ny
  ball.vz -= 2 * dot * nz
}

/** Step just inside the circle so a missed ball does not strike the same point again. */
export function passShield(ball: BallBody): void {
  const y = ballHeight(ball)
  const length = Math.hypot(ball.x, y, ball.z) || 1
  const step = 0.08
  ball.x -= (ball.x / length) * step
  ball.z -= (ball.z / length) * step
  if (ball.y !== undefined || ball.vy) ball.y = y - (y / length) * step
}

export function farSurface(x: number): 'target' | 'far' {
  return Math.abs(x) <= COURT.targetHalfWidth ? 'target' : 'far'
}
