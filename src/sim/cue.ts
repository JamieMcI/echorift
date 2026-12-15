export type CueSide =
  | 'left'
  | 'right'
  | 'top'
  | 'bottom'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'

export type EdgeCue = {
  side: CueSide
  time: number
  color: number
  ballId: string
  /** Degrees beyond the horizontal field of view. */
  marginDeg: number
}

export const CUE_SIDES = [
  'left',
  'right',
  'top',
  'bottom',
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
] as const satisfies readonly CueSide[]

const EDGE_BLEND_DEG = 4

export function cueStrength(cue: EdgeCue): number {
  const urgency = Math.min(1, Math.max(0, (2.6 - cue.time) / 2.6))
  const edge = Math.min(1, cue.marginDeg / EDGE_BLEND_DEG)
  return urgency * edge
}
