import { degToRad } from './angles'

export type Quat = { x: number; y: number; z: number; w: number }
export type Vec3 = { x: number; y: number; z: number }

export function quatMultiply(a: Quat, b: Quat): Quat {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  }
}

export function quatNormalize(q: Quat): Quat {
  const length = Math.hypot(q.x, q.y, q.z, q.w) || 1
  return { x: q.x / length, y: q.y / length, z: q.z / length, w: q.w / length }
}

export function quatInverse(q: Quat): Quat {
  const lengthSquared = q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w || 1
  return {
    x: -q.x / lengthSquared,
    y: -q.y / lengthSquared,
    z: -q.z / lengthSquared,
    w: q.w / lengthSquared,
  }
}

export function quatFromAxisAngle(axis: Vec3, radians: number): Quat {
  const length = Math.hypot(axis.x, axis.y, axis.z) || 1
  const half = radians / 2
  const s = Math.sin(half) / length
  return quatNormalize({
    x: axis.x * s,
    y: axis.y * s,
    z: axis.z * s,
    w: Math.cos(half),
  })
}

/** Three.js Euler order YXZ, matching DeviceOrientationControls. */
export function quatFromEulerYXZ(xRad: number, yRad: number, zRad: number): Quat {
  const c1 = Math.cos(xRad / 2)
  const c2 = Math.cos(yRad / 2)
  const c3 = Math.cos(zRad / 2)
  const s1 = Math.sin(xRad / 2)
  const s2 = Math.sin(yRad / 2)
  const s3 = Math.sin(zRad / 2)
  return quatNormalize({
    x: s1 * c2 * c3 + c1 * s2 * s3,
    y: c1 * s2 * c3 - s1 * c2 * s3,
    z: c1 * c2 * s3 - s1 * s2 * c3,
    w: c1 * c2 * c3 + s1 * s2 * s3,
  })
}

export function rotateByQuat(q: Quat, v: Vec3): Vec3 {
  const rotated = quatMultiply(quatMultiply(q, { x: v.x, y: v.y, z: v.z, w: 0 }), quatInverse(q))
  return { x: rotated.x, y: rotated.y, z: rotated.z }
}

export function lookVector(q: Quat): Vec3 {
  return rotateByQuat(q, { x: 0, y: 0, z: -1 })
}

/** Yaw then local pitch. Positive heading looks right; positive pitch looks up. */
export function cameraQuaternion(headingDeg: number, pitchDeg: number): Quat {
  const yaw = quatFromAxisAngle({ x: 0, y: 1, z: 0 }, degToRad(-headingDeg))
  const pitch = quatFromAxisAngle({ x: 1, y: 0, z: 0 }, degToRad(pitchDeg))
  return quatNormalize(quatMultiply(yaw, pitch))
}
