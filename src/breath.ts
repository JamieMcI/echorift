// Shared clock for seed, filaments and scales. Phase in radians, elapsed in seconds.
export function breathPhase(seat: number, elapsed: number) {
  return elapsed * [1.16, 1.05, 1.32, .94][seat] + seat * 1.7
}
