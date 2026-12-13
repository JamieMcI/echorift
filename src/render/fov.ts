import { degToRad } from '../angles'

/**
 * Vertical field of view, in degrees, for a fixed horizontal field of view.
 * `aspect` is width / height. Three.js cameras take the vertical angle.
 */
export function verticalFovDegrees(horizontalFovDegrees: number, aspect: number): number {
  const halfHorizontal = degToRad(horizontalFovDegrees) / 2
  const halfVertical = Math.atan(Math.tan(halfHorizontal) / aspect)
  return (halfVertical * 2 * 180) / Math.PI
}
