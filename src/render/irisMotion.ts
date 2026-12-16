import { chargeRatio } from '../sim/charge'
import type { FourCorners } from '../sim/fourCorners'

type Corner = FourCorners['corners'][number]
const clamp = (n: number) => Math.min(1, Math.max(0, n))
const smooth = (n: number) => n*n*(3-2*n)

// Keep the cupped membrane and the visible orb on the same growth curve.
export const heldScale = (ratio: number) => .57 + .46*ratio

// Time comes from the match so a hidden tab cannot advance a catch or recoil.
export function irisMotion(corner: Corner, elapsed: number, reduced = false) {
  const held = corner.alive && corner.held
  const age = held ? Math.max(0,elapsed-held.since) : 0
  const ratio = chargeRatio(age)
  const contact = corner.alive && !held ? corner.lastReturn : undefined
  const block = contact?.kind === 'block'
  const progress = contact ? clamp((elapsed-contact.at)/(block ? .24 : .42)) : 1
  return {
    ballId: held ? held.ball.id : contact?.ballId ?? 0,
    charge: held ? (ratio-.5)/1.5 : 0,
    scale: heldScale(ratio),
    cup: held ? (reduced ? 1 : smooth(clamp(age/.16))) : 0,
    strain: reduced ? 0 : smooth(clamp((age-2)/2)),
    progress,
    pulse: reduced ? 0 : (1-progress)*(block ? .6 : 1),
    recoil: reduced || block ? 0 : Math.sin(progress*Math.PI*3)*(1-progress)**2,
  }
}
