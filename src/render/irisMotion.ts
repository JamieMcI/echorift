import { chargeRatio } from '../sim/charge'
import { protectedAim, SEATS, type FourCorners } from '../sim/fourCorners'

type Corner = FourCorners['corners'][number]
// The camera may turn between fixed steps. Give the Iris, filaments and
// held orb the same pose for this draw without advancing the simulation.
export function visualAim(match: FourCorners, heading: number, pitch: number): Corner {
  const blue = match.corners[0]
  const aim = protectedAim(0, SEATS[0].heading + heading)
  const elevation = match.elevated ? pitch : 0
  if (blue.aim === aim && blue.pitch === elevation) return blue
  return { ...blue, aim, pitch: elevation }
}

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

// The view closes independently of launch speed. Use the original hold length
// on release so a short catch never produces a full-screen withdrawal.
export function tendrilMotion(corner: Corner, elapsed: number) {
  const held = corner.alive && corner.held
  const last = corner.alive && corner.lastReturn
  const release = !held && last && last.kind === 'release' ? last : undefined
  const age = held ? Math.max(0,elapsed-held.since) : release?.heldSeconds ?? 0
  const retreat = release ? smooth(clamp((elapsed-release.at)/.32)) : 0
  const reach = smooth(clamp(age/.45))*(1-retreat)
  const growth = smooth(clamp((age-2)/3))
  return {
    reach,
    feed: smooth(clamp(age/2)),
    growth: growth*(1-retreat),
    cover: smooth(clamp((age-3.5)/1.5))*(1-retreat)**3,
    fade: 1-retreat,
    ballId: held ? held.ball.id : release?.ballId ?? 0,
  }
}
