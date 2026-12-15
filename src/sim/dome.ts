import { degToRad, radToDeg } from '../angles'
import { COURT, FORTRESS } from '../tuning'
import { ballClimb, ballHeight, headingOf, inboundSphere, type BallBody } from './court'

export type ShellHit = {
  t: number
  x: number
  y: number
  z: number
  id: string
}

const COLUMN_CENTERS = [-40, -20, 0, 20, 40] as const

/** Elevation of the flat ball plane on the near glass, in degrees. */
export function ballPlanePitch(): number {
  const radius = FORTRESS.glass + COURT.ballRadius
  return radToDeg(Math.asin(COURT.ballAltitude / radius))
}

export function nearRowCenters(): readonly number[] {
  const mid = ballPlanePitch()
  return [mid - FORTRESS.tileDeg, mid, mid + FORTRESS.tileDeg]
}

/** Direction from a dome center. Pitch 0 is the ball plane, not the horizon. */
export function defenseDirection(
  headingDeg: number,
  pitchDeg: number,
  elevated: boolean,
): { x: number; y: number; z: number } {
  const pitch = degToRad((elevated ? pitchDeg : 0) + ballPlanePitch())
  const heading = degToRad(headingDeg)
  return {
    x: Math.cos(pitch) * Math.sin(heading),
    y: Math.sin(pitch),
    z: -Math.cos(pitch) * Math.cos(heading),
  }
}

function nearest(value: number, centers: readonly number[], half: number): number | null {
  let best: number | null = null
  let gap = half
  for (const center of centers) {
    const distance = Math.abs(value - center)
    if (distance <= gap) {
      gap = distance
      best = center
    }
  }
  return best
}

/** Tile under a point on the near glass, or null outside the patch. */
export function nearTileId(x: number, y: number, z: number): string | null {
  const radius = Math.hypot(x, y, z)
  if (radius < 1e-4) return null
  const heading = headingOf(x, z)
  const signed = heading > 180 ? heading - 360 : heading
  const pitch = radToDeg(Math.asin(Math.min(1, Math.max(-1, y / radius))))
  const column = nearest(signed, COLUMN_CENTERS, FORTRESS.tileDeg / 2)
  const row = nearest(pitch, nearRowCenters(), FORTRESS.tileDeg / 2)
  if (column === null || row === null) return null
  return `near:${column}:${row}`
}

export function farCenter(): { x: number; y: number; z: number } {
  return { x: 0, y: 0, z: FORTRESS.farCenterZ }
}

/** Yaw the court-facing direction, then lift it. Positive lift raises the plate. */
function aimPlate(yaw: number, lift: number, midY: number, midZ: number): { x: number; y: number; z: number } {
  const yawedZ = midZ * Math.cos(yaw)
  const x = midZ * Math.sin(yaw)
  const y = midY * Math.cos(lift) + yawedZ * Math.sin(lift)
  const z = yawedZ * Math.cos(lift) - midY * Math.sin(lift)
  const length = Math.hypot(x, y, z) || 1
  return { x: x / length, y: y / length, z: z / length }
}

function farPlateDirs(): { id: string; x: number; y: number; z: number }[] {
  const radius = FORTRESS.glass + COURT.ballRadius
  const step = FORTRESS.farPlateMeters / radius
  const midY = COURT.ballAltitude / radius
  const midZ = Math.sqrt(Math.max(0, 1 - midY * midY))
  const plates: { id: string; x: number; y: number; z: number }[] = []
  for (const row of [-1, 0, 1]) {
    for (const col of [-1, 0, 1]) {
      plates.push({ id: `far:${col}:${row}`, ...aimPlate(col * step, row * step, midY, midZ) })
    }
  }
  return plates
}

const FAR_PLATES = farPlateDirs()

export function nearTileCenters(): { id: string; x: number; y: number; z: number }[] {
  const tiles: { id: string; x: number; y: number; z: number }[] = []
  for (const column of COLUMN_CENTERS) {
    for (const row of nearRowCenters()) {
      const dir = defenseDirection(column, row - ballPlanePitch(), true)
      tiles.push({
        id: `near:${column}:${row}`,
        x: dir.x * FORTRESS.glass,
        y: dir.y * FORTRESS.glass,
        z: dir.z * FORTRESS.glass,
      })
    }
  }
  return tiles
}

export function farPlateCenters(): { id: string; x: number; y: number; z: number }[] {
  const center = farCenter()
  return FAR_PLATES.map((plate) => ({
    id: plate.id,
    x: center.x + plate.x * FORTRESS.glass,
    y: center.y + plate.y * FORTRESS.glass,
    z: center.z + plate.z * FORTRESS.glass,
  }))
}

function farPlateHalfAngle(): number {
  const radius = FORTRESS.glass + COURT.ballRadius
  return FORTRESS.farPlateMeters / radius / 2
}

/** Plate under a point measured from the far dome's center. */
export function farPlateId(x: number, y: number, z: number): string | null {
  const center = farCenter()
  const dx = x - center.x
  const dy = y - center.y
  const dz = z - center.z
  const length = Math.hypot(dx, dy, dz)
  if (length < 1e-4) return null
  const nx = dx / length
  const ny = dy / length
  const nz = dz / length
  const limit = Math.cos(farPlateHalfAngle())
  let best: { id: string; dot: number } | null = null
  for (const plate of FAR_PLATES) {
    const dot = nx * plate.x + ny * plate.y + nz * plate.z
    if (dot < limit) continue
    if (!best || dot > best.dot) best = { id: plate.id, dot }
  }
  return best?.id ?? null
}

export function nextNearTile(
  ball: BallBody,
  timeLeft: number,
  broken: readonly string[],
): ShellHit | null {
  const hit = inboundSphere(ball, timeLeft, { x: 0, y: 0, z: 0 }, FORTRESS.glass + COURT.ballRadius)
  if (!hit) return null
  const id = nearTileId(hit.x, hit.y, hit.z)
  if (!id || broken.includes(id)) return null
  return { ...hit, id }
}

export function nextFarPlate(
  ball: BallBody,
  timeLeft: number,
  broken: readonly string[],
): ShellHit | null {
  const hit = inboundSphere(ball, timeLeft, farCenter(), FORTRESS.glass + COURT.ballRadius)
  if (!hit) return null
  const id = farPlateId(hit.x, hit.y, hit.z)
  if (!id || broken.includes(id)) return null
  return { ...hit, id }
}

/** Vertical core, so a flat shot on the ball plane still meets it. */
export function nextCore(
  ball: BallBody,
  timeLeft: number,
  center: { x: number; z: number },
): ShellHit | null {
  const ox = ball.x - center.x
  const oz = ball.z - center.z
  const a = ball.vx * ball.vx + ball.vz * ball.vz
  if (a < 1e-8) return null
  const b = 2 * (ox * ball.vx + oz * ball.vz)
  const c = ox * ox + oz * oz - FORTRESS.coreRadius * FORTRESS.coreRadius
  const disc = b * b - 4 * a * c
  if (disc < 0) return null
  const root = Math.sqrt(disc)
  const vy = ballClimb(ball)
  for (const t of [(-b - root) / (2 * a), (-b + root) / (2 * a)]) {
    if (t <= 1e-8 || t > timeLeft + 1e-8) continue
    const x = ball.x + ball.vx * t
    const y = ballHeight(ball) + vy * t
    const z = ball.z + ball.vz * t
    if (y < 0.2 || y > FORTRESS.ceiling - 0.2) continue
    const inward = (x - center.x) * ball.vx + (z - center.z) * ball.vz < 0
    if (!inward) continue
    return { t, x, y, z, id: 'core' }
  }
  return null
}

export type Fragment = {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  shell: 'near' | 'far'
}

/** Picture of a break. Near pieces fall inward. Far pieces drift toward the open court. */
export function fragmentBurst(x: number, y: number, z: number, shell: 'near' | 'far'): Fragment[] {
  const length = Math.hypot(x, z) || 1
  return [0, 1, 2, 3].map((index) => {
    const spread = (index - 1.5) * 0.35
    const inward = shell === 'near'
    return {
      x,
      y,
      z,
      vx: inward ? (-x / length) * 1.4 + spread : spread,
      vy: (inward ? 0.8 : 0.6) + index * (inward ? 0.15 : 0.2),
      vz: inward ? (-z / length) * 1.4 : 2.2,
      age: 0,
      shell,
    }
  })
}
