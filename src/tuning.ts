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

/** Elevated flight only. Flat looking stays at PITCH_LIMIT_DEG. */
export const PITCH_LIMIT_ELEVATED_DEG = 30

export const ORIENTATION_SILENCE_MS = 1500

export const MAX_PIXEL_RATIO = 2

export const PORTRAIT_WIDTH_OVER_HEIGHT = 9 / 16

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
  /**
   * Ball-center radius of the shield sphere.
   * The visible shell is FORTRESS.shield (4.35); the center stops one ball radius outside it.
   */
  shieldRadius: 4.69,
  shieldWidthDeg: 20,
  targetHalfWidth: 1.6,
  /** Practice feed, and the incoming speed when a held ball has none stored. */
  throwSpeed: 8,
} as const

/**
 * Hemispherical fortress. Lengths are meters. Angles are degrees.
 * Glass crown meets the ceiling at y = 4. The far dome's back rests on the far wall.
 */
export const FORTRESS = {
  glass: 4,
  ceiling: 4,
  shield: 4.35,
  orbClearance: 0.7,
  tileDeg: 20,
  farCenterZ: -22,
  farPlateMeters: 2,
  practiceSpeed: 8,
  maxSpeed: 16,
  coreRadius: 0.55,
  /** Live fireballs, counting one that is held. */
  maxBalls: 6,
} as const

export const FIREBALL = {
  amber: 0xff9a3c,
  blue: 0x8eb7ff,
} as const
