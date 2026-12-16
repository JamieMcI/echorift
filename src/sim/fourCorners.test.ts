import { describe, expect, it } from 'vitest'
import { courtPitch } from '../input/aim'
import { COURT } from '../tuning'
import { GUARD_RADIUS, SEATS, cornerCue, createFourCorners, direction, nextCornerContact, stepFourCorners } from './fourCorners'

const input = { aim: 0, armed: false, release: false, grip: false }
const forward = direction(SEATS[0]!.heading)

function feed(state: ReturnType<typeof createFourCorners>, distance = 5) {
  const { center } = SEATS[0]!
  state.balls.push({ id: 0, p: { x: center.x + distance * forward.x, z: center.z + distance * forward.z },
    v: { x: -8 * forward.x, z: -8 * forward.z }, trail: [], owner: null })
}

describe('Four Corners', () => {
  it('keeps a warning above the seed even in planar flight', () => {
    const state = createFourCorners()
    feed(state,10)
    expect(cornerCue(state,SEATS[0].heading,0)).toBeUndefined()
    expect(cornerCue(state,SEATS[0].heading,-60)?.side).toBe('top')
  })

  it('tracks simultaneous wall and ceiling banks independently until they fade', () => {
    const state = createFourCorners()
    state.ballLimit = 2
    state.balls.push(
      { id: 0, p: { x: 0, z: -17.6 }, y: 2, v: { x: 0, z: -8 }, trail: [], owner: null },
      { id: 1, p: { x: 0, z: 0 }, y: 7.6, vy: 8, v: { x: 1, z: 0 }, trail: [], owner: null },
    )
    const high = { ...input, elevated: true }
    stepFourCorners(state, 1/60, high)
    expect(state.banks.map(hit => hit.surface)).toEqual([0, 'ceiling'])
    for (let i = 0; i < 31; i++) stepFourCorners(state, 1/60, high)
    expect(state.banks).toHaveLength(0)
  })

  it('keeps floor contacts separate from the honeycomb', () => {
    const state = createFourCorners()
    state.balls.push({ id: 0, p: { x: 0, z: 0 }, y: .4, vy: -8, v: { x: 1, z: 0 }, trail: [], owner: null })
    stepFourCorners(state, 1/60, { ...input, elevated: true })
    expect(state.impact).toBeTruthy()
    expect(state.banks).toHaveLength(0)
  })

  it('reflects at the clipped boundary behind an eliminated seat', () => {
    const state = createFourCorners()
    state.corners[0]!.alive = false
    feed(state)
    const contact = nextCornerContact(state, state.balls[0]!)
    expect(contact?.seat).toBeUndefined()
    expect(contact?.t).toBeGreaterThan(0)
    expect(contact?.t).toBeLessThan(5 / 8)
  })

  it.each([false, true])('uses the 300ms contact deadline with Height %s', elevated => {
    const press = { ...input, armed: true, grip: true, elevated }
    for (const arrival of [.299, .3, .301]) {
      const state = createFourCorners()
      feed(state, GUARD_RADIUS + COURT.ballRadius + 8*arrival)
      stepFourCorners(state,.29,press)
      stepFourCorners(state,.02,press)
      const blue = state.corners[0]
      if (arrival < .3) {
        expect(blue.held).toBeNull()
        expect(blue.lastReturn?.kind).toBe('block')
        expect(Math.hypot(state.balls[0].v.x, state.balls[0].v.z, state.balls[0].vy ?? 0)).toBeCloseTo(8)
      } else {
        expect(blue.held?.ball.id).toBe(0)
        expect(blue.preparation).toBeUndefined()
      }
    }
  })

  it('requires fresh preparation after lifting or losing the grip', () => {
    const press = { ...input, armed: true, grip: true }
    for (const stop of [input, { ...input, release: true, grip: true }, { ...press, release: true }]) {
      const state = createFourCorners()
      stepFourCorners(state,.4,press)
      stepFourCorners(state,1/60,stop)
      feed(state)
      stepFourCorners(state,.1,press)
      expect(state.corners[0].lastReturn?.kind).toBe('block')
    }
  })

  it('blocks at the same speed and catches and releases using the charge curve', () => {
    const state = createFourCorners()
    feed(state)
    stepFourCorners(state, 0.1, input)
    expect(Math.hypot(state.balls[0]!.v.x, state.balls[0]!.v.z)).toBeCloseTo(8)
    state.balls = []
    stepFourCorners(state,.3,{ ...input, armed: true, grip: true, elevated: state.elevated })
    feed(state)
    stepFourCorners(state, 0.1, { ...input, armed: true, grip: true })
    expect(state.corners[0]!.held).not.toBeNull()
    expect(state.balls).toHaveLength(0)
    stepFourCorners(state, 1 / 60, { ...input, release: true, grip: true })
    expect(state.corners[0]!.held).toBeNull()
    expect(Math.hypot(state.balls[0]!.v.x, state.balls[0]!.v.z)).toBeCloseTo(4.133333)
  })

  it('damages a tile when the shield is away and eliminates that seat on the next hit through the opening', () => {
    const state = createFourCorners()
    for (let i = 0; i < 2; i++) {
      state.balls = []
      feed(state)
      stepFourCorners(state, 0.15, { ...input, aim: 80 })
    }
    expect(state.corners[0]!.broken.size).toBe(1)
    expect(state.corners[0]!.alive).toBe(false)
  })

  it('keeps two fireballs in the court across a long bot rally', () => {
    const state = createFourCorners()
    state.ballLimit = 2
    for (let i = 0; i < 60 * 120; i++) {
      stepFourCorners(state, 1 / 60, input)
      expect(state.balls.length + state.corners.filter((c) => c.held).length).toBeLessThanOrEqual(2)
      for (const { p } of state.balls) {
        expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThan(18)
        expect(Math.abs(p.x) + Math.abs(p.z)).toBeLessThan(24)
      }
    }
    expect(state.corners.some((corner, i) => i > 0 && corner.broken.size > 0)).toBe(true)
  })

  it('climbs and rebounds off the ceiling while height is on', () => {
    const state = createFourCorners()
    state.elevated = true
    state.balls.push({
      id: 3,
      p: { x: 0, z: 0 },
      v: { x: 0, z: 0 },
      y: 6.8,
      vy: 6,
      owner: null,
      trail: [],
    })
    stepFourCorners(state, 0.2, { ...input, elevated: true, pitch: 20 })
    const ball = state.balls[0]!
    expect(ball.vy).toBeLessThan(0)
    expect(ball.y).toBeLessThan(8)
    state.balls = []
    stepFourCorners(state,.3,{ ...input, armed: true, grip: true, elevated: state.elevated })
    feed(state)
    stepFourCorners(state, 0.1, { ...input, elevated: true, pitch: 0, armed: true, grip: true })
    expect(state.corners[0]!.held).not.toBeNull()
    stepFourCorners(state, 1 / 60, { ...input, elevated: true, pitch: 24, release: true, grip: true })
    const thrown = state.balls[0]!
    expect(thrown.vy).toBeGreaterThan(1)
    expect(Math.hypot(thrown.v.x, thrown.vy ?? 0, thrown.v.z)).toBeCloseTo(4.133333)
  })
})

describe('Crown defense', () => {
  function bank(tilt: number, armed = false) {
    const state = createFourCorners()
    feed(state,.55)
    Object.assign(state.balls[0],{ y:6, vy:8, v:{ x:0, z:0 } })
    const pitch = courtPitch(tilt,true)
    for (let i=0; i<42; i++) {
      stepFourCorners(state,1/60,{ ...input, elevated:true, pitch, armed, grip:armed })
    }
    return state
  }

  it('blocks a ceiling bank that breaks the crown at level aim', () => {
    expect(bank(0).corners[0].broken.size).toBe(1)
    const state = bank(45)
    expect(state.corners[0].broken.size).toBe(0)
    expect(state.corners[0].lastReturn?.kind).toBe('block')
    expect(state.balls[0].vy).toBeGreaterThan(0)
  })

  it('catches overhead and releases inside the court even at the side stop', () => {
    const state = bank(45,true)
    expect(state.corners[0].held).toBeTruthy()
    stepFourCorners(state,1/60,{...input, aim:90, elevated:true, pitch:82, grip:true, release:true})
    const { p, vy } = state.balls[0]
    const center = SEATS[0].center
    expect((p.x-center.x)*forward.x+(p.z-center.z)*forward.z).toBeGreaterThan(COURT.ballRadius)
    expect(vy).toBeGreaterThan(0)
  })

  it('clears the high warning when a ball at a different bearing comes into view', () => {
    const state = createFourCorners()
    state.elevated = true
    feed(state,.55)
    Object.assign(state.balls[0],{ y:6, vy:-8, v:{ x:0, z:0 } })
    const side = SEATS[0].heading+60
    expect(cornerCue(state,side,0)?.side).toBe('top-left')
    expect(cornerCue(state,side,82)).toBeUndefined()
  })
})

it.each([true, false])('serves six distinct fireballs including held shots, Height %s', elevated => {
  const state = createFourCorners()
  state.ballLimit = 6
  let peak = 0, heldAtCapacity = false
  for (let i=0; i<720; i++) {
    stepFourCorners(state, 1/60, { ...input, armed:true, grip:true, elevated })
    const held = state.corners.flatMap(c => c.held ? [c.held.ball] : [])
    const live = [...state.balls, ...held]
    expect(new Set(live.map(b => b.id)).size).toBe(live.length)
    expect(live.length).toBeLessThanOrEqual(6)
    peak = Math.max(peak,live.length)
    if (live.length === 6 && held.length) heldAtCapacity = true
  }
  expect(peak).toBe(6)
  expect(heldAtCapacity).toBe(true)
})
