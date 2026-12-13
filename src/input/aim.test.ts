import { describe, expect, it } from 'vitest'
import { DRAG_DEG_PER_PIXEL, PITCH_LIMIT_DEG } from '../tuning'
import { headingsById, createWorld } from '../sim/world'
import { createAim, dragAim, recenterAim, setRawHeading } from './aim'

describe('dragAim', () => {
  it('crosses north from 359° to 1° when dragging right', () => {
    const aim = createAim()
    setRawHeading(aim, 359)
    dragAim(aim, 2 / DRAG_DEG_PER_PIXEL, 0)
    expect(aim.headingDeg).toBeCloseTo(1)
  })

  it('wraps the other way when dragging left', () => {
    const aim = createAim()
    setRawHeading(aim, 1)
    dragAim(aim, -2 / DRAG_DEG_PER_PIXEL, 0)
    expect(aim.headingDeg).toBeCloseTo(359)
  })

  it('clamps pitch', () => {
    const aim = createAim()
    dragAim(aim, 0, -10_000)
    expect(aim.pitchDeg).toBe(PITCH_LIMIT_DEG)
    dragAim(aim, 0, 10_000)
    expect(aim.pitchDeg).toBe(-PITCH_LIMIT_DEG)
  })
})

describe('recenterAim', () => {
  it('zeros heading and leaves landmark bearings alone', () => {
    const world = createWorld()
    const before = headingsById(world)
    const aim = createAim()
    setRawHeading(aim, 200)
    aim.pitchDeg = 12
    recenterAim(aim, false)
    expect(aim.headingDeg).toBe(0)
    expect(aim.pitchDeg).toBe(12)
    expect(headingsById(world)).toEqual(before)
  })

  it('keeps later sensor headings relative to the new offset', () => {
    const aim = createAim()
    setRawHeading(aim, 80)
    recenterAim(aim, false)
    setRawHeading(aim, 90)
    expect(aim.headingDeg).toBeCloseTo(10)
  })

  it('clears pitch in drag mode', () => {
    const aim = createAim()
    dragAim(aim, 40, -20)
    recenterAim(aim, true)
    expect(aim.headingDeg).toBe(0)
    expect(aim.pitchDeg).toBe(0)
  })
})
