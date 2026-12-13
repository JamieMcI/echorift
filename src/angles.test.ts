import { describe, expect, it } from 'vitest'
import { headingForward, shortestDelta, wrapDegrees } from './angles'

function dot(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
): number {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

describe('wrapDegrees', () => {
  it('keeps a turn from 359° to 1° inside one step', () => {
    expect(wrapDegrees(359 + 2)).toBe(1)
    expect(wrapDegrees(1 - 2)).toBe(359)
    expect(wrapDegrees(-1)).toBe(359)
    expect(wrapDegrees(360)).toBe(0)
  })
})

describe('shortestDelta', () => {
  it('measures +2° from 359° to 1°', () => {
    expect(shortestDelta(359, 1)).toBe(2)
    expect(shortestDelta(1, 359)).toBe(-2)
  })

  it('treats a half turn as 180° and a full turn as 0°', () => {
    expect(shortestDelta(0, 180)).toBe(180)
    expect(shortestDelta(10, 10)).toBe(0)
  })
})

describe('headingForward', () => {
  it('looks north at 0° and right at 90°', () => {
    const north = headingForward(0)
    expect(north.x).toBeCloseTo(0)
    expect(north.z).toBeCloseTo(-1)
    const right = headingForward(90)
    expect(right.x).toBeCloseTo(1)
    expect(right.z).toBeCloseTo(0)
  })

  it('turns smoothly across north', () => {
    const samples = [358, 359, 0, 1, 2].map(headingForward)
    for (let i = 1; i < samples.length; i++) {
      expect(dot(samples[i - 1]!, samples[i]!)).toBeGreaterThan(0.999)
    }
    expect(dot(headingForward(359), headingForward(1))).toBeCloseTo(Math.cos((2 * Math.PI) / 180), 5)
  })
})
