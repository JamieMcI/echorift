import { wrapDegrees } from '../angles'
import { DRAG_DEG_PER_PIXEL, PITCH_LIMIT_DEG } from '../tuning'

export type AimState = {
  rawHeadingDeg: number
  yawOffsetDeg: number
  headingDeg: number
  pitchDeg: number
}

export function createAim(): AimState {
  return { rawHeadingDeg: 0, yawOffsetDeg: 0, headingDeg: 0, pitchDeg: 0 }
}

function publish(aim: AimState): void {
  aim.headingDeg = wrapDegrees(aim.rawHeadingDeg - aim.yawOffsetDeg)
}

export function setRawHeading(aim: AimState, rawHeadingDeg: number): void {
  aim.rawHeadingDeg = wrapDegrees(rawHeadingDeg)
  publish(aim)
}

export function dragAim(aim: AimState, deltaXPx: number, deltaYPx: number): void {
  aim.rawHeadingDeg = wrapDegrees(aim.rawHeadingDeg + deltaXPx * DRAG_DEG_PER_PIXEL)
  const pitch = aim.pitchDeg - deltaYPx * DRAG_DEG_PER_PIXEL
  aim.pitchDeg = Math.min(PITCH_LIMIT_DEG, Math.max(-PITCH_LIMIT_DEG, pitch))
  publish(aim)
}

/** Zeros heading by moving the input offset. World bearings are not an input. */
export function recenterAim(aim: AimState, resetPitch: boolean): void {
  aim.yawOffsetDeg = aim.rawHeadingDeg
  if (resetPitch) aim.pitchDeg = 0
  publish(aim)
}
