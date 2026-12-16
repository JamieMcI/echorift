import { breathPhase } from '../breath'
import { CATCH_PREP_SECONDS, DORMANCY_SECONDS, REGROW_SECONDS } from '../tuning'
import type { FourCorners } from '../sim/fourCorners'

type Corner = FourCorners['corners'][number]

function rise(t: number) {
  const x = Math.max(0, Math.min(1,t))
  return x*x*(3-2*x)
}

function pulse(t: number, peak: number, width: number) {
  return 1-rise(Math.abs(t-peak)/width)
}

// All ages are measured from confirmed contacts. Drawing another frame never
// starts an effect, and a fresh round has no references to old contacts.
export function lifeAt(seat: number, corner: Corner, elapsed: number, reduced = false) {
  const age = corner.alive ? 0 : elapsed - (corner.dormantAt ?? -Infinity)
  const sleep = reduced && !corner.alive ? 1 : rise(age/DORMANCY_SECONDS)
  const start = reduced ? 1 : elapsed/REGROW_SECONDS
  const phase = breathPhase(seat, reduced ? 0 : Math.min(elapsed,corner.dormantAt ?? Infinity))
  const roots = rise(start/.28)*(1-rise((sleep-.42)/.58))
  const branches = rise((start-.12)/.46)*(1-rise((sleep-.16)/.52))
  const energy = rise(start/.44)*(1-rise((sleep-.52)/.48))
  let blockAge = Infinity
  for (const at of corner.blockedAt.values()) blockAge = Math.min(blockAge,elapsed-at)
  const returnLight = corner.alive && !reduced ? pulse(blockAge,.59,.26) : 0
  const fold = rise((start-.05)/.46)*(1-rise((sleep-.33)/.67))
  const breath = reduced ? 0 : Math.sin(phase)*energy

  let contraction = 0
  if (!reduced && corner.alive) {
    for (const at of corner.brokenAt.values()) {
      contraction = Math.max(contraction,pulse(elapsed-at,.16,.16),.45*pulse(elapsed-at,.32,.24))
    }
  }
  const prep = corner.preparation
  const preparing = corner.alive && !corner.held && prep && prep.ended === undefined
    ? rise((elapsed-prep.since)/CATCH_PREP_SECONDS) : 0
  const feeding = corner.held && corner.alive ? rise((elapsed-corner.held.since)/.22) : 0
  const intactAt = (tile: number) => {
    if (!corner.broken.has(tile)) return 1
    return reduced ? 0 : 1-rise((elapsed-(corner.brokenAt.get(tile) ?? -Infinity))/.27)
  }
  function sector(tile: number) {
    const intact = intactAt(tile)
    let ripple = 0, recoil = 0
    if (!reduced && corner.alive) {
      for (const [from,at] of corner.blockedAt) {
        const distance = Math.abs(tile-from)
        if (distance <= 2) ripple = Math.max(ripple,
          pulse(elapsed-at,.07+.085*distance,.15)/(1+.58*distance))
      }
      for (const [from,at] of corner.brokenAt) {
        if (Math.abs(tile-from) === 1) recoil = Math.max(recoil,pulse(elapsed-at,.12,.22))
      }
    }
    const stagger = .07*Math.abs(tile-4)/4
    const open = (row: number) => rise((start-.35-stagger-row*.105)/.37)
      * (1-rise((sleep-.08*(2-row))/.49))*intact
    return { open, ripple, recoil, lost: corner.broken.has(tile) }
  }

  return { contraction, preparing, feeding, phase, roots, branches, energy, fold, breath, sleep, sector, intactAt, returnLight,
    inward: reduced || blockAge > .7 || !corner.alive ? -1 : blockAge/.7,
    reflection: energy*(1+.08*breath+.25*returnLight) }
}

export type Life = ReturnType<typeof lifeAt>
