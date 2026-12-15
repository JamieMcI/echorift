import { describe, expect, it } from 'vitest'
import { SEATS, createFourCorners, direction, nextCornerContact, stepFourCorners } from './fourCorners'

const input = { aim: 0, armed: false, release: false, grip: false }
const forward = direction(SEATS[0]!.heading)

function feed(state: ReturnType<typeof createFourCorners>, distance = 5) {
  const { center } = SEATS[0]!
  state.balls.push({ id: 0, p: { x: center.x + distance * forward.x, z: center.z + distance * forward.z },
    v: { x: -8 * forward.x, z: -8 * forward.z }, trail: [], owner: null })
}

describe('Four Corners', () => {
  it('reflects at the clipped boundary behind an eliminated seat', () => {
    const state = createFourCorners()
    state.corners[0]!.alive = false
    feed(state)
    const contact = nextCornerContact(state, state.balls[0]!)
    expect(contact?.seat).toBeUndefined()
    expect(contact?.t).toBeGreaterThan(0)
    expect(contact?.t).toBeLessThan(5 / 8)
  })

  it('blocks at the same speed and catches and releases using the charge curve', () => {
    const state = createFourCorners()
    feed(state)
    stepFourCorners(state, 0.1, input)
    expect(Math.hypot(state.balls[0]!.v.x, state.balls[0]!.v.z)).toBeCloseTo(8)
    state.balls = []
    feed(state)
    stepFourCorners(state, 0.1, { ...input, armed: true })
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
        expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThan(12)
        expect(Math.abs(p.x) + Math.abs(p.z)).toBeLessThan(16)
      }
    }
    expect(state.corners.some((corner, i) => i > 0 && corner.broken.size > 0)).toBe(true)
  })
})
