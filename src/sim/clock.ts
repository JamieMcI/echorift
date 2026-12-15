import { FIXED_STEP_SECONDS, MAX_FRAME_SECONDS } from '../tuning'

export type Clock = {
  accumulator: number
}

export function createClock(): Clock {
  return { accumulator: 0 }
}

export function resetClock(clock: Clock): void {
  clock.accumulator = 0
}

/**
 * Fixed steps for one frame. Leftover time is kept for the next frame.
 * A stalled frame is capped so a hidden tab cannot leap the rally ahead.
 */
export function advanceClock(clock: Clock, frameDt: number, stepSeconds = FIXED_STEP_SECONDS): number {
  const dt = Math.min(Math.max(frameDt, 0), MAX_FRAME_SECONDS)
  clock.accumulator += dt
  let steps = 0
  const cap = 8
  while (clock.accumulator >= stepSeconds && steps < cap) {
    clock.accumulator -= stepSeconds
    steps += 1
  }
  if (steps === cap) clock.accumulator = 0
  return steps
}
