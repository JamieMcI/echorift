import { inhaleStrength } from '../sim/inhale'
import { CATCH_PREP_SECONDS, INHALE } from '../tuning'
import { chargeRatio } from '../sim/charge'
import { irisPitch, protectedAim, SEATS, type FourCorners } from '../sim/fourCorners'

type Corner = FourCorners['corners'][number]
// The camera may turn between fixed steps. Give the Iris, filaments and
// held orb the same pose for this draw without advancing the simulation.
export function visualAim(match: FourCorners, heading: number, pitch: number): Corner {
  const blue = match.corners[0]
  const elevation = irisPitch(pitch,match.elevated,!!blue.held)
  const aim = protectedAim(0, SEATS[0].heading + heading, blue.held ? elevation : 0)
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
  const prep = corner.preparation
  const readyAge = corner.alive && !held && prep && prep.ended === undefined
    ? elapsed - prep.since - CATCH_PREP_SECONDS : -1
  const block = contact?.kind === 'block'
  const progress = contact ? clamp((elapsed-contact.at)/(block ? .24 : .42)) : 1
  return {
    ballId: held ? held.ball.id : contact?.ballId ?? 0,
    charge: held ? (ratio-.5)/1.5 : 0,
    scale: heldScale(ratio),
    cup: held ? (reduced ? 1 : smooth(clamp(age/.16))) : 0,
    strain: reduced ? 0 : smooth(clamp((age-2)/2)),
    pull: inhaleStrength(corner,elapsed),
    ready: readyAge < -1e-9 ? 0 : .2 + (reduced ? 0 : .8*(1-smooth(clamp(readyAge/.24)))),
    progress,
    pulse: reduced ? 0 : (1-progress)*(block ? .6 : 1),
    recoil: reduced || block ? 0 : Math.sin(progress*Math.PI*3)*(1-progress)**2,
  }
}

// Refraction grows independently of launch speed. Use the original hold length
// on release so a short catch never produces a full-screen withdrawal.
export function tendrilMotion(corner: Corner, elapsed: number) {
  const held = corner.alive && corner.held
  const last = corner.alive && corner.lastReturn
  const prep = corner.alive && !held ? corner.preparation : undefined
  const release = !held && !prep && last && last.kind === 'release' ? last : undefined
  const age = held ? Math.max(0,elapsed-held.since) : release?.heldSeconds ?? 0
  const retreat = release ? smooth(clamp((elapsed-release.at)/.32)) : 0
  const withdrawal = prep?.ended === undefined ? 0 : smooth(clamp((elapsed-prep.ended)/.2))
  const reach = prep ? clamp(((prep.ended ?? elapsed)-prep.since)/CATCH_PREP_SECONDS)*(1-withdrawal)
    : held || release ? 1-retreat : 0
  const growth = smooth(clamp((age-2)/3))
  const waiting = prep ? (prep.ended ?? elapsed)-prep.since : 0
  const strain = smooth(clamp((waiting-INHALE.full)/2))*(1-withdrawal)
  const pull = inhaleStrength(corner,elapsed)
  return {
    reach,
    pull,
    feed: smooth(clamp(age/2)),
    growth: growth*(1-retreat),
    cover: prep ? .58*strain : smooth(clamp((age-3)/2))*(1-retreat)**3,
    preparing: !!prep,
    fade: 1-retreat-withdrawal,
    ballId: held ? held.ball.id : release?.ballId ?? 0,
  }
}
