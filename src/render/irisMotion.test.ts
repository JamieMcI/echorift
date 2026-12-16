import { describe, expect, it } from 'vitest'
import { createFourCorners, direction, SEATS, stepFourCorners } from '../sim/fourCorners'
import { irisMotion, visualAim } from './irisMotion'

const input = { aim: 0, armed: true, grip: true, release: false }
function arrival(armed = true) {
  const match = createFourCorners()
  const { center, heading } = SEATS[0]
  const d = direction(heading)
  match.balls.push({ id: 1, p: { x: center.x+5*d.x, z: center.z+5*d.z },
    v: { x: -8*d.x, z: -8*d.z }, trail: [], owner: null })
  stepFourCorners(match, .1, { ...input, armed })
  return match
}

describe('Iris', () => {
  it('tracks a turn between simulation steps without moving the simulated grip', () => {
    const match = arrival()
    match.elevated = true
    const forward = SEATS[0].heading
    const left = visualAim(match,356,12)
    const right = visualAim(match,4,-8)
    expect(left.aim).toBeCloseTo(forward-4)
    expect(right.aim).toBeCloseTo(forward+4)
    expect(right.pitch).toBe(-8)
    expect(left.held).toBe(match.corners[0].held)
    expect(match.corners[0].aim).toBe(forward)
    expect(match.corners[0].pitch).toBe(0)
  })

  it('respects the rim stops and planar flight when the camera looks beyond them', () => {
    const match = createFourCorners()
    expect(visualAim(match,93,20).aim).toBe(SEATS[0].heading+80)
    expect(visualAim(match,-120,-20).aim).toBe(SEATS[0].heading-80)
    expect(visualAim(match,30,20).pitch).toBe(0)
  })

  it('cups the orb, then strains only past full charge using match time', () => {
    const match = arrival()
    const corner = match.corners[0]
    const at = (age: number) => irisMotion(corner,match.elapsed+age)
    expect(at(0)).toMatchObject({ ballId: 1, cup: 0, strain: 0 })
    expect(at(.2).cup).toBe(1)
    expect(at(2)).toMatchObject({ charge: 1, strain: 0 })
    expect(at(3).strain).toBeCloseTo(.5)
    expect(at(10).strain).toBe(1)
    expect(at(10).scale).toBe(at(2).scale)
    expect(irisMotion(corner,10,true)).toMatchObject({ cup: 1, strain: 0 })
  })

  it('only recoils on a valid release and clears the effect on reset', () => {
    const match = arrival()
    const corner = match.corners[0]
    stepFourCorners(match,1/60,{ ...input, grip: false, release: true })
    expect(corner.lastReturn).toBeUndefined()
    stepFourCorners(match,1/60,{ ...input, release: true })
    const now = match.elapsed+.06
    expect(irisMotion(corner,now).recoil).toBeGreaterThan(0)
    expect(irisMotion(corner,now,true)).toMatchObject({ recoil: 0, pulse: 0 })
    expect(irisMotion(corner,now+1)).toMatchObject({ recoil: 0, pulse: 0 })
    expect(irisMotion(createFourCorners().corners[0],0).pulse).toBe(0)
  })

  it('leaves the shell exposed to a second arrival during a long hold', () => {
    const match = arrival()
    const corner = match.corners[0]
    match.elapsed += 4
    match.ballLimit = 2
    const { center, heading } = SEATS[0]
    const d = direction(heading)
    match.balls.push({ id: 0, p: { x: center.x+5*d.x, z: center.z+5*d.z },
      v: { x: -8*d.x, z: -8*d.z }, trail: [], owner: null })
    stepFourCorners(match,.15,input)
    expect(corner.broken.size).toBe(1)
    expect(irisMotion(corner,match.elapsed)).toMatchObject({ ballId: 1, cup: 1, strain: 1, pulse: 0 })
  })

  it('gives a block a short pulse without occupying the Iris', () => {
    const match = arrival(false)
    const corner = match.corners[0]
    expect(corner.held).toBeNull()
    expect(irisMotion(corner,match.elapsed)).toMatchObject({ pulse: .6, recoil: 0, cup: 0 })
    expect(irisMotion(corner,match.elapsed+.25).pulse).toBe(0)
  })
})
