import { degToRad, radToDeg, shortestDelta } from '../angles'
import { COURT, CROWN, FORTRESS } from '../tuning'

export type Point = { x: number; z: number }
type Pose = { aim: number; pitch: number }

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
const HELD_DISTANCE = GUARD_RADIUS + FORTRESS.orbClearance

// A cupped ball must have room for its full radius, even at the lowest aim.
const heldFloorDeg = radToDeg(Math.asin((COURT.ballRadius+.015-COURT.ballAltitude) /
  HELD_DISTANCE))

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

export const add = (a: Point, b: Point, scale = 1): Point => ({ x: a.x + b.x * scale, z: a.z + b.z * scale })
export const dot = (a: Point, b: Point): number => a.x * b.x + a.z * b.z
export const length = (p: Point): number => Math.hypot(p.x, p.z)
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

export const WALLS = PERIMETER.map((a, i) => {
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
  const span = HELD_DISTANCE*Math.cos(degToRad(heldPitch))
  const limit = Math.min(90-SHIELD_ANGLE/2,radToDeg(Math.acos(Math.min(1,(COURT.ballRadius+.015)/span))))
  return forward + Math.max(-limit, Math.min(limit, delta))
}

export const tileHeading = (seat: number, tile: number): number =>
  SEATS[seat]!.heading + (tile - (TILE_COUNT - 1) / 2) * TILE_ANGLE

// Input heading is relative to Blue. Both angles are in degrees.
export function localPose(heading: number, pitch: number, elevated: boolean, holding: boolean): Pose {
  const elevation = irisPitch(pitch, elevated, holding)
  const aim = protectedAim(0, SEATS[0].heading + heading, holding ? elevation : 0)
  return { aim, pitch: elevation }
}

// Render the held ball at the exact point where a release starts.
// Keep the horizontal and vertical factors for launch velocity as well.
export function heldPose(seat: number, pose: Pose, elevated: boolean) {
  const forward = direction(pose.aim)
  const pitch = elevated ? degToRad(pose.pitch) : 0
  const horizontal = Math.cos(pitch)
  const vertical = Math.sin(pitch)
  const p = add(SEATS[seat].center, forward, HELD_DISTANCE * horizontal)
  const y = COURT.ballAltitude + HELD_DISTANCE * vertical
  return { p, y, forward, horizontal, vertical }
}

export function sectorIndex(delta: number) {
  return Math.max(0, Math.min(TILE_COUNT - 1, Math.floor((delta + 90) / TILE_ANGLE)))
}
