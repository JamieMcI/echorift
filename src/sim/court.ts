import { radToDeg, wrapDegrees } from '../angles'
import { COURT } from '../tuning'

export type BallBody = {
  x: number
  z: number
  vx: number
  vz: number
}

export type WallId = 'left' | 'right' | 'near' | 'far'

export type SurfaceId = WallId | 'target' | 'shield'

export type Contact =
  | { kind: 'wall'; t: number; surface: WallId }
  | { kind: 'corner'; t: number; surfaces: [WallId, WallId] }
  | { kind: 'shield'; t: number; x: number; z: number }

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

function wallCandidates(ball: BallBody, timeLeft: number): { t: number; surface: WallId }[] {
  const limits = courtLimits()
  const hits: { t: number; surface: WallId }[] = []
  const consider = (t: number, surface: WallId) => {
    if (t > 1e-8 && t <= timeLeft + 1e-8) hits.push({ t, surface })
  }
  if (ball.vx > 1e-8) consider((limits.right - ball.x) / ball.vx, 'right')
  else if (ball.vx < -1e-8) consider((limits.left - ball.x) / ball.vx, 'left')
  if (ball.vz > 1e-8) consider((limits.near - ball.z) / ball.vz, 'near')
  else if (ball.vz < -1e-8) consider((limits.far - ball.z) / ball.vz, 'far')
  hits.sort((a, b) => a.t - b.t)
  return hits
}

function shieldCrossing(ball: BallBody, timeLeft: number): { t: number; x: number; z: number } | null {
  const radius = COURT.shieldRadius
  const a = ball.vx * ball.vx + ball.vz * ball.vz
  if (a < 1e-8) return null
  const b = 2 * (ball.x * ball.vx + ball.z * ball.vz)
  const c = ball.x * ball.x + ball.z * ball.z - radius * radius
  const disc = b * b - 4 * a * c
  if (disc < 0) return null
  const root = Math.sqrt(disc)
  const times = [(-b - root) / (2 * a), (-b + root) / (2 * a)]
  let best: { t: number; x: number; z: number } | null = null
  for (const t of times) {
    if (t <= 1e-8 || t > timeLeft + 1e-8) continue
    const x = ball.x + ball.vx * t
    const z = ball.z + ball.vz * t
    const inward = x * ball.vx + z * ball.vz < 0
    if (!inward) continue
    if (!best || t < best.t) best = { t, x, z }
  }
  return best
}

/** Earliest wall, corner, or inward shield crossing within `timeLeft`. */
export function nextContact(ball: BallBody, timeLeft: number): Contact | null {
  const walls = wallCandidates(ball, timeLeft)
  const shield = shieldCrossing(ball, timeLeft)
  let wall: Contact | null = null
  if (walls.length >= 2 && walls[1]!.t - walls[0]!.t <= SIMULTANEOUS) {
    wall = { kind: 'corner', t: walls[0]!.t, surfaces: [walls[0]!.surface, walls[1]!.surface] }
  } else if (walls.length >= 1) {
    wall = { kind: 'wall', t: walls[0]!.t, surface: walls[0]!.surface }
  }
  if (shield && (!wall || shield.t <= wall.t)) {
    return { kind: 'shield', t: shield.t, x: shield.x, z: shield.z }
  }
  return wall
}

export function advance(ball: BallBody, seconds: number): void {
  ball.x += ball.vx * seconds
  ball.z += ball.vz * seconds
}

export function reflectWall(ball: BallBody, surface: WallId): void {
  if (surface === 'left' || surface === 'right') ball.vx = -ball.vx
  else ball.vz = -ball.vz
}

export function reflectCorner(ball: BallBody): void {
  ball.vx = -ball.vx
  ball.vz = -ball.vz
}

/** Bounce off the defensive circle. The normal points from the player through the ball. */
export function reflectShield(ball: BallBody): void {
  const length = Math.hypot(ball.x, ball.z) || 1
  const nx = ball.x / length
  const nz = ball.z / length
  const dot = ball.vx * nx + ball.vz * nz
  ball.vx -= 2 * dot * nx
  ball.vz -= 2 * dot * nz
}

/** Step just inside the circle so a missed ball does not strike the same point again. */
export function passShield(ball: BallBody): void {
  const length = Math.hypot(ball.x, ball.z) || 1
  ball.x -= (ball.x / length) * 0.05
  ball.z -= (ball.z / length) * 0.05
}

export function placeOnShield(headingDeg: number): { x: number; z: number } {
  const heading = (headingDeg * Math.PI) / 180
  return {
    x: Math.sin(heading) * (COURT.shieldRadius + 0.08),
    z: -Math.cos(heading) * (COURT.shieldRadius + 0.08),
  }
}

export function outwardVelocity(headingDeg: number, speed: number): { vx: number; vz: number } {
  const heading = (headingDeg * Math.PI) / 180
  return { vx: Math.sin(heading) * speed, vz: -Math.cos(heading) * speed }
}

export function farSurface(x: number): 'target' | 'far' {
  return Math.abs(x) <= COURT.targetHalfWidth ? 'target' : 'far'
}
