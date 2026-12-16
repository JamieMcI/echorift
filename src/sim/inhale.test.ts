import { describe, expect, it } from 'vitest'
import { FIXED_STEP_SECONDS as dt } from '../tuning'
import { createFourCorners, direction, heading, GUARD_RADIUS, SEATS, stepFourCorners, type FourCorners } from './fourCorners'
import { bendFlight, inhaleStrength } from './inhale'

const press = { aim: 0, grip: true, armed: true, release: false }
const lift = { ...press, armed: false, release: true }
const crossing = (id = 0): FourCorners['balls'][number] =>
  ({ id, p: { x: 0, z: 0 }, v: { x: 8, z: 0 }, trail: [], owner: null })

function ready() {
  const match = createFourCorners()
  match.elapsed = 3
  match.corners[0].preparation = { since: 0 }
  match.balls.push(crossing())
  return match
}

describe('Inhale', () => {
  it('leaves a normal catch alone and builds most of the pull in the third second', () => {
    const blue = ready().corners[0]
    expect([.3,1,2,3,8].map(t => inhaleStrength(blue,t))).toEqual([0,0,.25,1,1])
    blue.alive = false
    expect(inhaleStrength(blue,8)).toBe(0)
  })

  it('breaks a repeating side bank when tracked and catches at the original speed', () => {
    const idle = createFourCorners(), active = createFourCorners()
    for (const match of [idle,active]) {
      // Isolate the human gesture from the new rotating bot attempts.
      for (const rival of match.corners.slice(1)) rival.alive = false
      const ball = crossing()
      ball.p.x = -16
      match.balls.push(ball)
      for (let i=0; i<600 && !match.corners[0].held; i++) {
        const dx = ball.p.x-SEATS[0].center.x, dz = ball.p.z-SEATS[0].center.z
        const aim = heading({ x: dx, z: dz })-SEATS[0].heading
        stepFourCorners(match,dt,{ ...press, aim, armed: match === active })
      }
    }
    expect(idle.balls[0].p.z).toBe(0)
    expect(active.corners[0].held?.speed).toBeCloseTo(8)
    expect(inhaleStrength(active.corners[0],active.elapsed)).toBe(0)
  })

  it('falls off with aim and stops steering immediately on lift or cancellation', () => {
    const bend = (aim: number) => {
      const match = ready()
      stepFourCorners(match,dt,{ ...press, aim })
      if (aim === 24) expect(match.balls[0].pulls?.[0]).toBe(0)
      return match.balls[0].v.z
    }
    expect(bend(0)).toBeGreaterThan(bend(14))
    expect(bend(14)).toBeGreaterThan(0)
    expect(bend(24)).toBe(0)
    for (const input of [lift,{ ...press, armed:false, grip:false }]) {
      const match = ready()
      stepFourCorners(match,dt,press)
      const v = { ...match.balls[0].v }
      stepFourCorners(match,dt,input)
      expect(match.balls[0].v).toEqual(v)
      expect(match.balls[0].pulls?.[0]).toBe(0)
    }
  })

  it('bends both balls but leaves the second alone once the first is held', () => {
    const match = ready()
    match.ballLimit = 2
    const second = crossing(1)
    second.p.x = 1
    match.balls.push(second)
    stepFourCorners(match,dt,press)
    expect(match.balls.every(b => b.v.z>0 && b.vy===0)).toBe(true)
    const first = match.balls[0]
    const { center, heading } = SEATS[0]
    const d = direction(heading)
    first.p = { x: center.x+5*d.x, z: center.z+5*d.z }
    first.v = { x: -8*d.x, z: -8*d.z }
    for (let i=0; i<6; i++) stepFourCorners(match,dt,press)
    expect(match.corners[0].held?.ball).toBe(first)
    const v = { ...second.v }
    stepFourCorners(match,dt,press)
    expect(second.v).toEqual(v)
  })

  it('lets Amber track a repeating bank and then relax the field', () => {
    const match = createFourCorners()
    const ball = crossing(4)
    ball.p.x = -16
    match.balls.push(ball)
    const advance = (frames: number) => {
      for (let i=0; i<frames; i++) stepFourCorners(match,dt,{...press, grip:false, armed:false})
    }
    advance(300)
    expect(match.corners[2].preparation).toBeDefined()
    expect(ball.pulls?.[2]).toBe(0)
    advance(120)
    expect(ball.pulls?.[2]).toBeGreaterThan(.45)
    expect(ball.p.z).toBeLessThan(0)
    advance(75)
    expect(ball.pulls?.[2]).toBe(0)
  })

  it('retains both colors when equal pulls cancel across the diagonal', () => {
    const match = ready()
    match.corners[2].preparation = { since: 0 }
    const ball = match.balls[0]
    bendFlight(match,ball,SEATS,GUARD_RADIUS,dt)
    expect(ball.pulls).toEqual([1,0,1,0])
    expect(ball.v.x).toBeCloseTo(8)
    expect(ball.v.z).toBeCloseTo(0)
  })

  it('steers high flight in three dimensions without gaining speed', () => {
    const match = ready()
    const ball = match.balls[0]
    ball.y = 5
    stepFourCorners(match,dt,{ ...press, elevated: true, pitch: 13 })
    expect(ball.vy).toBeLessThan(0)
    expect(Math.hypot(ball.v.x,ball.v.z,ball.vy!)).toBeCloseTo(8)
  })
})
