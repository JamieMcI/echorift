import { describe, expect, it } from 'vitest'
import { createFourCorners, direction, SEATS, stepFourCorners, tileHeading } from '../sim/fourCorners'
import { DORMANCY_SECONDS, REGROW_SECONDS } from '../tuning'
import { lifeAt } from './life'

const input = { aim: 0, grip: false, armed: false, release: false }
function incoming(tile: number) {
  const d = direction(tileHeading(0,tile))
  const { center } = SEATS[0]
  return {
    id: tile, owner: null, trail: [],
    p: { x: center.x+5*d.x, z: center.z+5*d.z },
    v: { x: -8*d.x, z: -8*d.z },
  }
}

describe('Round responses', () => {
  it('grows roots, branches and all rows before serving', () => {
    const match = createFourCorners()
    const at = (time: number) => lifeAt(0,match.corners[0],time)
    expect(at(.15).roots).toBeGreaterThan(0)
    expect(at(.15).branches).toBe(0)
    expect(at(.48).branches).toBeGreaterThan(0)
    expect(at(.48).sector(4).open(0)).toBe(0)
    expect(at(.8).sector(4).open(0)).toBeGreaterThan(at(.8).sector(4).open(2))
    expect(at(REGROW_SECONDS).sector(8).open(2)).toBeCloseTo(1)
    stepFourCorners(match,REGROW_SECONDS,input)
    expect(match.balls).toHaveLength(0)
    for (let i=0; i<14; i++) stepFourCorners(match,1/60,input)
    expect(match.balls).toHaveLength(1)
  })

  it('retains a block and a separate broken sector from one step', () => {
    const match = createFourCorners()
    match.elapsed = 2
    match.ballLimit = 2
    match.balls.push(incoming(4),incoming(6))
    stepFourCorners(match,.15,input)
    const blue = match.corners[0]
    const at = (age: number) => lifeAt(0,blue,match.elapsed+age)
    expect(blue.blockedAt.get(4)).toBe(match.elapsed)
    expect(blue.brokenAt.get(6)).toBe(match.elapsed)
    expect(at(.07).sector(4).ripple).toBeCloseTo(1)
    expect(at(.15).sector(3).ripple).toBeGreaterThan(0)
    expect(at(.12).sector(7).recoil).toBeCloseTo(1)
    expect(at(.12).sector(6).open(1)).toBeGreaterThan(0)
    expect(at(.3).sector(6).open(1)).toBe(0)
    expect(at(.3).sector(5).open(1)).toBe(1)
    expect(at(.59).returnLight).toBeCloseTo(1)
    expect(at(1).returnLight).toBe(0)
  })

  it('accepts a breach during retraction and finishes folding after the winner freezes', () => {
    const match = createFourCorners()
    match.elapsed = 2
    match.corners[1].alive = match.corners[3].alive = false
    for (let i=0; i<2; i++) {
      match.balls = [incoming(6)]
      stepFourCorners(match,.15,input)
    }
    const blue = match.corners[0]
    expect(match.winner).toBe(2)
    expect(blue.dormantAt).toBe(match.elapsed)
    const now = match.elapsed
    stepFourCorners(match,1,input)
    expect(match.elapsed).toBe(now)
    expect(lifeAt(0,blue,now).fold).toBe(1)
    expect(lifeAt(0,blue,now+DORMANCY_SECONDS)).toMatchObject({ fold: 0, reflection: 0, branches: 0 })
    expect(lifeAt(0,blue,now,true).fold).toBe(0)
    const reset = createFourCorners().corners[0]
    expect(lifeAt(0,reset,0,true).sector(6).open(1)).toBe(1)
    expect(reset.brokenAt.size+reset.blockedAt.size).toBe(0)
  })
})
