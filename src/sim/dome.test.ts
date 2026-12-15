import { describe, expect, it } from 'vitest'
import { COURT, FORTRESS } from '../tuning'
import { farPlateId, fragmentBurst, nearTileId } from './dome'

describe('dome tiles', () => {
  it('names the near tile on the ball plane straight ahead', () => {
    const id = nearTileId(0, COURT.ballAltitude, -(FORTRESS.glass + COURT.ballRadius))
    expect(id?.startsWith('near:0:')).toBe(true)
  })

  it('names the center far plate', () => {
    const radius = FORTRESS.glass + COURT.ballRadius
    const y = COURT.ballAltitude
    const z = FORTRESS.farCenterZ + Math.sqrt(radius * radius - y * y)
    expect(farPlateId(0, y, z)).toBe('far:0:0')
  })

  it('sends near fragments inward and far fragments toward the court', () => {
    const near = fragmentBurst(0, 1, -4, 'near')
    expect(near.every((piece) => piece.vz > 0)).toBe(true)
    const far = fragmentBurst(0, 1, -18, 'far')
    expect(far.every((piece) => piece.vz > 0)).toBe(true)
  })
})
