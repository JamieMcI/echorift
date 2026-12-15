import { describe, expect, it } from 'vitest'
import { FORTRESS } from '../tuning'
import { chargeRatio, launchSpeed } from './charge'

describe('charge curve', () => {
  it('matches the table and the steps between rows', () => {
    expect(chargeRatio(0)).toBeCloseTo(0.5)
    expect(chargeRatio(0.25)).toBeCloseTo(0.75)
    expect(chargeRatio(0.5)).toBeCloseTo(1)
    expect(chargeRatio(1)).toBeCloseTo(1.5)
    expect(chargeRatio(1.5)).toBeCloseTo(1.75)
    expect(chargeRatio(2)).toBeCloseTo(2)
    expect(chargeRatio(4)).toBeCloseTo(2)
  })

  it('caps a second charged return', () => {
    expect(launchSpeed(8, 0)).toBeCloseTo(4)
    expect(launchSpeed(8, 0.5)).toBeCloseTo(8)
    expect(launchSpeed(8, 2)).toBeCloseTo(16)
    expect(launchSpeed(16, 2)).toBe(FORTRESS.maxSpeed)
    expect(launchSpeed(0, 2)).toBe(FORTRESS.maxSpeed)
  })
})
