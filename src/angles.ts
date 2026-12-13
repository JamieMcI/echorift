/** Degrees wrapped to [0, 360). */
export function wrapDegrees(degrees: number): number {
  const wrapped = degrees % 360
  return wrapped < 0 ? wrapped + 360 : wrapped
}

/**
 * Signed shortest turn from `fromDeg` to `toDeg`.
 * Positive is to the right. Range is (-180, 180].
 */
export function shortestDelta(fromDeg: number, toDeg: number): number {
  const delta = wrapDegrees(toDeg - fromDeg)
  return delta > 180 ? delta - 360 : delta
}

export function degToRad(degrees: number): number {
  return (degrees * Math.PI) / 180
}

export function radToDeg(radians: number): number {
  return (radians * 180) / Math.PI
}

/** Unit forward for a heading. Y is up; 0° looks down negative Z. */
export function headingForward(headingDeg: number): { x: number; y: number; z: number } {
  const heading = degToRad(headingDeg)
  return { x: Math.sin(heading), y: 0, z: -Math.cos(heading) }
}

export function bodyPosition(
  headingDeg: number,
  distance: number,
  altitude: number,
): { x: number; y: number; z: number } {
  const forward = headingForward(headingDeg)
  return { x: forward.x * distance, y: altitude, z: forward.z * distance }
}

/**
 * Heading of a look vector, in degrees. Positive is to the right.
 * Returns null when the look direction is too close to straight up or down.
 */
export function headingFromLook(look: { x: number; y: number; z: number }): number | null {
  if (Math.hypot(look.x, look.z) < 1e-4) return null
  return wrapDegrees(radToDeg(Math.atan2(look.x, -look.z)))
}

export function pitchFromLook(look: { x: number; y: number; z: number }): number {
  return radToDeg(Math.asin(Math.min(1, Math.max(-1, look.y))))
}
