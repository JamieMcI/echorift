import { describe, expect, it } from 'vitest'
import { verticalFovDegrees } from './fov'

describe('verticalFovDegrees', () => {
  it('matches the horizontal angle when the view is square', () => {
    expect(verticalFovDegrees(45, 1)).toBeCloseTo(45)
    expect(verticalFovDegrees(90, 1)).toBeCloseTo(90)
  })

  it('grows in a portrait window and shrinks in a wide one', () => {
    expect(verticalFovDegrees(45, 9 / 16)).toBeGreaterThan(45)
    expect(verticalFovDegrees(45, 2)).toBeLessThan(45)
  })

  it('converts 45° horizontal at 9:16', () => {
    expect(verticalFovDegrees(45, 9 / 16)).toBeCloseTo(72.734, 2)
  })
})
