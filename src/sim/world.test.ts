import { describe, expect, it } from 'vitest'
import { advanceClock, createClock, resetClock } from './clock'
import { createWorld, headingsById, stepWorld } from './world'

describe('stepWorld', () => {
  it('orbits the wanderer and leaves landmarks fixed', () => {
    const world = createWorld()
    const before = headingsById(world)
    const wanderer = world.bodies.find((body) => body.id === 'wanderer')
    if (!wanderer) throw new Error('missing wanderer')
    stepWorld(world, 0.5)
    expect(wanderer.headingDeg).toBeCloseTo(72)
    expect(headingsById(world).spire).toBe(before.spire)
    expect(headingsById(world).gate).toBe(before.gate)
    expect(headingsById(world).well).toBe(before.well)
  })

  it('wraps the wanderer from 359° to 1°', () => {
    const world = createWorld()
    const wanderer = world.bodies.find((body) => body.id === 'wanderer')
    if (!wanderer) throw new Error('missing wanderer')
    wanderer.headingDeg = 359
    stepWorld(world, 0.5)
    expect(wanderer.headingDeg).toBeCloseTo(1)
    expect(world.bodies.find((body) => body.id === 'spire')?.headingDeg).toBe(0)
  })

  it('ignores a rate written onto a landmark', () => {
    const world = createWorld()
    const spire = world.bodies.find((body) => body.id === 'spire')
    if (!spire) throw new Error('missing spire')
    spire.degreesPerSecond = 90
    stepWorld(world, 1)
    expect(spire.headingDeg).toBe(0)
  })
})

describe('advanceClock', () => {
  it('drops accumulated time when the clock is reset', () => {
    const clock = createClock()
    advanceClock(clock, 0.05)
    resetClock(clock)
    expect(clock.accumulator).toBe(0)
    expect(advanceClock(clock, 5)).toBe(6)
    expect(clock.accumulator).toBeCloseTo(0)
  })

  it('does not spend a paused gap', () => {
    const clock = createClock()
    resetClock(clock)
    const steps = advanceClock(clock, 1 / 60)
    expect(steps).toBe(1)
  })
})
