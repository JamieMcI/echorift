/**
 * Angular unit: degrees.
 * Headings wrap to [0, 360). 0° is north: the view on Start and after Recenter.
 * Positive heading is a turn to the right (clockwise viewed from above).
 * World axes: Y up, camera forward along negative Z.
 * A body at heading h sits at (sin h, altitude, -cos h).
 */

export const HORIZONTAL_FOV_DEG = 45

export const EYE_HEIGHT = 1.6

export const FIXED_STEP_SECONDS = 1 / 60

export const MAX_FRAME_SECONDS = 0.1

export const DRAG_DEG_PER_PIXEL = 0.18

export const PITCH_LIMIT_DEG = 25

export const ORIENTATION_SILENCE_MS = 1500

export const MAX_PIXEL_RATIO = 2

export const PORTRAIT_WIDTH_OVER_HEIGHT = 9 / 16

export type LandmarkKind = 'spire' | 'gate' | 'well'

export type LandmarkTuning = {
  id: string
  kind: LandmarkKind
  headingDeg: number
  distance: number
  altitude: number
  color: number
}

export const LANDMARKS: readonly LandmarkTuning[] = [
  { id: 'spire', kind: 'spire', headingDeg: 0, distance: 56, altitude: 0, color: 0xd7e7ff },
  { id: 'gate', kind: 'gate', headingDeg: 128, distance: 48, altitude: 0, color: 0xff9a3c },
  { id: 'well', kind: 'well', headingDeg: 242, distance: 42, altitude: 0, color: 0x9b7cff },
]

export const WANDERER = {
  id: 'wanderer',
  headingDeg: 70,
  distance: 30,
  altitude: 6.5,
  degreesPerSecond: 4,
  color: 0xf4e2a8,
} as const

/**
 * Rectangular practice court, in world meters.
 * The player stands near the middle of the near short end (positive Z)
 * and looks toward the far wall (negative Z) at the start.
 * Collision insets and meshes both come from these values.
 */
export const COURT = {
  halfWidth: 8,
  nearZ: 5,
  farZ: -26,
  ballRadius: 0.34,
  ballAltitude: 1.12,
  shieldRadius: 4.6,
  shieldWidthDeg: 20,
  targetHalfWidth: 1.6,
  throwSpeed: 8,
} as const

export const FIREBALL = {
  amber: 0xff9a3c,
  blue: 0x8eb7ff,
} as const
