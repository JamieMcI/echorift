import { degToRad, headingFromLook, pitchFromLook, wrapDegrees } from '../angles'
import { cameraQuaternion, lookVector, quatFromAxisAngle, quatFromEulerYXZ, quatMultiply, quatNormalize, type Quat } from '../quat'

/** -90° about X, so an upright phone looks out along the horizon instead of out the top. */
const LEVEL_PHONE: Quat = { x: -Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }

/**
 * Device orientation in degrees, plus the screen's clockwise angle in degrees.
 * Euler order matches the W3C angles as used by Three.js: YXZ (beta, alpha, -gamma),
 * then the phone is leveled, then corrected for screen rotation.
 * Increasing alpha turns the device toward the west, which is a left turn.
 */
export function deviceQuaternion(
  alphaDeg: number,
  betaDeg: number,
  gammaDeg: number,
  screenDeg: number,
): Quat {
  const euler = quatFromEulerYXZ(degToRad(betaDeg), degToRad(alphaDeg), degToRad(-gammaDeg))
  const leveled = quatMultiply(euler, LEVEL_PHONE)
  const screen = quatFromAxisAngle({ x: 0, y: 0, z: 1 }, degToRad(-screenDeg))
  return quatNormalize(quatMultiply(leveled, screen))
}

function aimFromQuaternion(orientation: Quat): { headingDeg: number | null; pitchDeg: number } {
  const look = lookVector(orientation)
  return { headingDeg: headingFromLook(look), pitchDeg: pitchFromLook(look) }
}

/**
 * Heading and pitch of the phone, with roll removed.
 * A tilted phone yaws around a diagonal. Using that full rotation as the
 * camera tips the horizon onto its side, then levels it again halfway around.
 */
export function aimFromDevice(
  alphaDeg: number,
  betaDeg: number,
  gammaDeg: number,
  screenDeg: number,
): { headingDeg: number | null; pitchDeg: number } {
  return aimFromQuaternion(deviceQuaternion(alphaDeg, betaDeg, gammaDeg, screenDeg))
}

/** Subtracts a yaw offset around world up. Landmark bearings are not involved. */
export function applyYawOffset(relative: Quat, offsetDeg: number): Quat {
  const cancel = quatFromAxisAngle({ x: 0, y: 1, z: 0 }, degToRad(offsetDeg))
  return quatNormalize(quatMultiply(cancel, relative))
}

export type Pose = {
  orientation: Quat
  rawHeadingDeg: number
  headingDeg: number
  pitchDeg: number
}

export function poseFromDevice(
  neutral: Quat,
  alphaDeg: number,
  betaDeg: number,
  gammaDeg: number,
  screenDeg: number,
  yawOffsetDeg: number,
): Pose {
  const neutralAim = aimFromQuaternion(neutral)
  const neutralHeading = neutralAim.headingDeg ?? 0
  const current = aimFromDevice(alphaDeg, betaDeg, gammaDeg, screenDeg)
  const rawHeadingDeg = wrapDegrees((current.headingDeg ?? neutralHeading) - neutralHeading)
  const headingDeg = wrapDegrees(rawHeadingDeg - yawOffsetDeg)
  const pitchDeg = current.pitchDeg - neutralAim.pitchDeg
  return {
    orientation: cameraQuaternion(headingDeg, pitchDeg),
    rawHeadingDeg,
    headingDeg,
    pitchDeg,
  }
}
