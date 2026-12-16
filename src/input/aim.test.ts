import { describe, expect, it } from 'vitest'
import { LOOK_DOWN_DEG, DRAG_DEG_PER_PIXEL, PITCH_LIMIT_DEG } from '../tuning'
import { courtPitch, createAim, dragAim, recenterAim, setRawHeading } from './aim'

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
    expect(aim.pitchDeg).toBe(-LOOK_DOWN_DEG)
  })
})

describe('recenterAim', () => {
  it('zeros heading and leaves pitch when asked', () => {
    const aim = createAim()
    setRawHeading(aim, 200)
    aim.pitchDeg = 12
    recenterAim(aim, false)
    expect(aim.headingDeg).toBe(0)
    expect(aim.pitchDeg).toBe(12)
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

it('extends only upward aim and reverses without accumulating gain', () => {
  const aim = createAim()
  aim.pitchLimitDeg = 45
  for (const raw of [-68,0,15]) expect(courtPitch(raw,true)).toBe(raw)
  expect(courtPitch(25,false)).toBe(25)
  dragAim(aim,0,-250)
  expect(courtPitch(aim.pitchDeg,true)).toBe(82)
  dragAim(aim,0,250)
  expect(courtPitch(aim.pitchDeg,true)).toBe(0)
  for (let i=16; i<=45; i++) expect(courtPitch(i,true)).toBeGreaterThan(courtPitch(i-1,true))
})
