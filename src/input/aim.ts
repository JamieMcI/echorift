import { wrapDegrees } from '../angles'
import { CROWN, LOOK_DOWN_DEG, DRAG_DEG_PER_PIXEL, PITCH_LIMIT_DEG } from '../tuning'

export type AimState = {
  rawHeadingDeg: number
  yawOffsetDeg: number
  headingDeg: number
  pitchDeg: number
  /** Upper input stop for this flight mode. */
  pitchLimitDeg: number
}

export function createAim(): AimState {
  return {
    rawHeadingDeg: 0,
    yawOffsetDeg: 0,
    headingDeg: 0,
    pitchDeg: 0,
    pitchLimitDeg: PITCH_LIMIT_DEG,
  }
}

function publish(aim: AimState): void {
  aim.headingDeg = wrapDegrees(aim.rawHeadingDeg - aim.yawOffsetDeg)
}

export function setRawHeading(aim: AimState, rawHeadingDeg: number): void {
  aim.rawHeadingDeg = wrapDegrees(rawHeadingDeg)
  publish(aim)
}

export function lookPitch(pitch: number, limit: number) {
  return Math.min(limit, Math.max(-LOOK_DOWN_DEG, pitch))
}

// Transform the absolute input once per frame. Keep the raw drag position
// unscaled so reversing a gesture retraces the same path.
export function courtPitch(raw: number, elevated: boolean) {
  if (!elevated || raw <= CROWN.direct) return raw
  const pitch = Math.min(raw,CROWN.input)
  const t = (pitch-CROWN.direct)/(CROWN.input-CROWN.direct)
  return pitch + (CROWN.reach-CROWN.input)*t*t*(3-2*t)
}

export function dragAim(aim: AimState, deltaXPx: number, deltaYPx: number): void {
  aim.rawHeadingDeg = wrapDegrees(aim.rawHeadingDeg + deltaXPx * DRAG_DEG_PER_PIXEL)
  const pitch = aim.pitchDeg - deltaYPx * DRAG_DEG_PER_PIXEL
  aim.pitchDeg = lookPitch(pitch,aim.pitchLimitDeg)
  publish(aim)
}

/** Zeros heading by moving the input offset. World bearings are not an input. */
export function recenterAim(aim: AimState, resetPitch: boolean): void {
  aim.yawOffsetDeg = aim.rawHeadingDeg
  if (resetPitch) aim.pitchDeg = 0
  publish(aim)
}
