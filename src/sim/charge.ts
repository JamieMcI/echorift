import { FORTRESS } from '../tuning'

/** Hold time in seconds, launch speed as a fraction of the caught speed. */
const CURVE: readonly { time: number; ratio: number }[] = [
  { time: 0, ratio: 0.5 },
  { time: 0.5, ratio: 1 },
  { time: 1, ratio: 1.5 },
  { time: 2, ratio: 2 },
]

/** Interpolate the charge table. Past the last row the ratio stays at full charge. */
export function chargeRatio(heldSeconds: number): number {
  const time = Math.max(0, heldSeconds)
  const last = CURVE[CURVE.length - 1]!
  if (time >= last.time) return last.ratio
  for (let index = 0; index < CURVE.length - 1; index += 1) {
    const a = CURVE[index]!
    const b = CURVE[index + 1]!
    if (time > b.time) continue
    const span = b.time - a.time
    const blend = span <= 0 ? 0 : (time - a.time) / span
    return a.ratio + (b.ratio - a.ratio) * blend
  }
  return last.ratio
}

/** Launch speed. Successive charged returns cannot climb past the cap. */
export function launchSpeed(incomingSpeed: number, heldSeconds: number): number {
  const incoming = incomingSpeed > 0 ? incomingSpeed : FORTRESS.practiceSpeed
  return Math.min(FORTRESS.maxSpeed, incoming * chargeRatio(heldSeconds))
}
