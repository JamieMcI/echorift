import { describe, expect, it } from 'vitest'
import { COURT, LOOK_DOWN_DEG } from '../tuning'
import { heldPose } from '../sim/court'
import { createFourCorners, direction, SEATS, stepFourCorners } from '../sim/fourCorners'
import { irisMotion, tendrilMotion, visualAim } from './irisMotion'

const input = { aim: 0, armed: true, grip: true, release: false }
function arrival(armed = true, aim = 0, elevated = false) {
  const match = createFourCorners()
  stepFourCorners(match,.3,{ ...input, armed, aim, elevated })
  const { center, heading } = SEATS[0]
  const d = direction(heading)
  match.balls.push({ id: 1, p: { x: center.x+5*d.x, z: center.z+5*d.z },
    v: { x: -8*d.x, z: -8*d.z }, trail: [], owner: null })
  stepFourCorners(match, .1, { ...input, armed, aim, elevated })
  return match
}

describe('Iris', () => {
  it('reaches the rim, pulls and strains without charging the throw', () => {
    const match = createFourCorners()
    const blue = match.corners[0]
    stepFourCorners(match,.15,input)
    expect(tendrilMotion(blue,.15).reach).toBeCloseTo(.5)
    expect(irisMotion(blue,.15).ready).toBe(0)
    stepFourCorners(match,.15,input)
    expect(tendrilMotion(blue,.3).reach).toBe(1)
    expect(irisMotion(blue,.3).ready).toBe(1)
    expect(irisMotion(blue,6)).toMatchObject({ charge: 0, strain: 0, ready: .2 })
    expect(tendrilMotion(blue,3)).toMatchObject({ reach: 1, pull: 1, cover: 0 })
    expect(tendrilMotion(blue,6).cover).toBeGreaterThan(0)
    expect(tendrilMotion(blue,6).cover).toBeLessThan(1)
  })

  it('withdraws from the current length when a press ends early', () => {
    const match = createFourCorners()
    const blue = match.corners[0]
    stepFourCorners(match,.15,input)
    stepFourCorners(match,.1,{ ...input, armed: false, release: true })
    expect(tendrilMotion(blue,.25).reach).toBeCloseTo(.25)
    expect(tendrilMotion(blue,.36).reach).toBe(0)
    expect(irisMotion(blue,.36).ready).toBe(0)
  })

  it.each([false,true])('catches at 8° yaw and misses at 9° with Height %s', elevated => {
    for (const sign of [-1,1]) {
      expect(arrival(true,sign*8,elevated).corners[0].held).toBeTruthy()
      expect(arrival(true,sign*9,elevated).corners[0].held).toBeNull()
    }
  })

  it('keeps full power clear, then builds and clears refraction', () => {
    const match = arrival()
    const corner = match.corners[0]
    const at = (age: number) => tendrilMotion(corner,corner.held!.since+age)
    expect(at(0).reach).toBe(1)
    expect(at(.5).reach).toBe(1)
    expect(at(2)).toMatchObject({ feed: 1, growth: 0, cover: 0 })
    expect(at(3).growth).toBeGreaterThan(0)
    expect(at(3).cover).toBe(0)
    expect(at(4).cover).toBeCloseTo(.5)
    expect(at(30).cover).toBe(1)
    expect(at(5).cover).toBe(1)
    match.elapsed += 6
    stepFourCorners(match,1/60,{ ...input, armed: false, aim: 35, release: true })
    expect(corner.held).toBeNull()
    expect(corner.aim).toBeCloseTo(SEATS[0].heading+35)
    expect(tendrilMotion(corner,corner.lastReturn!.at).cover).toBe(1)
    expect(tendrilMotion(corner,match.elapsed+.12).cover).toBeLessThan(.5)
    expect(tendrilMotion(corner,match.elapsed+.33)).toMatchObject({ reach: 0, cover: 0 })
    expect(tendrilMotion(createFourCorners().corners[0],6).reach).toBe(0)
  })

  it.each([
    { elevated: true, aim: 90, pitch: 82 },
    { elevated: true, aim: -90, pitch: -68 },
    { elevated: false, aim: 359, pitch: 45 },
  ])('launches from the last displayed pose at $aim°, $pitch° with Height $elevated', ({ elevated, aim, pitch }) => {
    const match = arrival(true, 0, elevated)
    const drawn = visualAim(match, aim, pitch)
    const { p, y } = heldPose(0, drawn, elevated)
    const dt = 1/60
    stepFourCorners(match, dt, { ...input, aim, pitch, elevated, armed: false, release: true })
    const ball = match.balls[0]
    expect(match.corners[0].held).toBeNull()
    expect(ball.p.x - dt*ball.v.x).toBeCloseTo(p.x, 10)
    expect(ball.p.z - dt*ball.v.z).toBeCloseTo(p.z, 10)
    expect(ball.y! - dt*ball.vy!).toBeCloseTo(y, 10)
  })

  it('looks down independently of the Iris and releases into a floor bank', () => {
    const match = arrival(true,0,true)
    const pose = visualAim(match,0,-LOOK_DOWN_DEG)
    expect(pose.pitch).toBeGreaterThan(-10)
    stepFourCorners(match,1/60,{ ...input, elevated: true, pitch: -LOOK_DOWN_DEG })
    expect(match.corners[0].pitch).toBe(pose.pitch)
    stepFourCorners(match,.1,{ ...input, armed: false, release: true, elevated: true, pitch: -LOOK_DOWN_DEG })
    expect(match.balls[0].y).toBeGreaterThanOrEqual(COURT.ballRadius)
    expect(match.balls[0].vy).toBeGreaterThan(0)
    expect(visualAim(match,0,-LOOK_DOWN_DEG).pitch).toBe(-30)
    match.elevated = false
    expect(visualAim(match,0,-LOOK_DOWN_DEG).pitch).toBe(0)
  })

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
    expect(visualAim(match,93,20).aim).toBe(SEATS[0].heading+81.5)
    expect(visualAim(match,-120,-20).aim).toBe(SEATS[0].heading-81.5)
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
    stepFourCorners(match,1/60,{ ...input, armed: false, release: true })
    const now = match.elapsed+.06
    expect(tendrilMotion(corner,now).growth).toBe(0)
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
    expect(tendrilMotion(corner,match.elapsed).reach).toBe(0)
    expect(irisMotion(corner,match.elapsed)).toMatchObject({ pulse: .6, recoil: 0, cup: 0 })
    expect(irisMotion(corner,match.elapsed+.25).pulse).toBe(0)
  })
})
