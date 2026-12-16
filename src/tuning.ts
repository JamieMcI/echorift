/**
 * Angular unit: degrees.
 * Headings wrap to [0, 360). 0° is north: the view on Start and after Recenter.
 * Positive heading is a turn to the right (clockwise viewed from above).
 * World axes: Y up, camera forward along negative Z.
 * A body at heading h sits at (sin h, altitude, -cos h).
 */

export const HORIZONTAL_FOV_DEG = 45

/** Cloud bands cross the 45° window in three minutes of play. */
export const CLOUD_DRIFT_DEG_PER_SECOND = 0.25

export const EYE_HEIGHT = 1.6

// The opening serve waits for all three rows of scales to unfold.
export const REGROW_SECONDS = 1.6
export const DORMANCY_SECONDS = 1.15

export const CATCH_PREP_SECONDS = 0.3

/** Empty grip timing in seconds, lateral acceleration in m/s². */
export const INHALE = {
  start: 1, full: 3, halfAngleDeg: 22, acceleration: 9,
} as const

// Stagger distant attempts to leave quiet stretches between pulls.
export const BOT_INHALE = { first: 4.5, interval: 5.25, duration: 3.5 }

export const FIXED_STEP_SECONDS = 1 / 60

export const MAX_FRAME_SECONDS = 0.1

export const DRAG_DEG_PER_PIXEL = 0.18

/** Camera travel below the horizon, independent of the Iris. */
export const LOOK_DOWN_DEG = 68
export const HOME_SEED_OFFSET = .68
export const HOME_STONE_RADIUS = 1.55

export const PITCH_LIMIT_DEG = 25

/** Height mode, degrees. Input is relative to the recentered phone or drag. */
export const CROWN = { direct: 15, input: 45, reach: 82, down: 30 } as const

export const ORIENTATION_SILENCE_MS = 1500

export const MAX_BALLS = 6
export const TRAIL_SAMPLES = 12

export const MAX_PIXEL_RATIO = 2

/** Shared dome measurements. Lengths are meters. Angles are degrees. */
export const COURT = {
  ballRadius: 0.34,
  ballAltitude: 1.12,
  shieldWidthDeg: 17,
} as const

export const FORTRESS = {
  glass: 4,
  shield: 4.35,
  orbClearance: 0.7,
  practiceSpeed: 8,
  maxSpeed: 16,
} as const
