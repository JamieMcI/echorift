import { describe, expect, it } from 'vitest'
import { COURT } from '../tuning'
import {
  advance,
  courtLimits,
  nextContact,
  reflectCorner,
  reflectShield,
  reflectWall,
  type BallBody,
} from './court'

function speed(ball: BallBody): number {
  return Math.hypot(ball.vx, ball.vz)
}

describe('court rebounds', () => {
  it('sends a square hit straight back', () => {
    const limits = courtLimits()
    const ball: BallBody = { x: limits.right - 1, z: -10, vx: 4, vz: 0 }
    const before = speed(ball)
    const hit = nextContact(ball, 1)
    expect(hit?.kind).toBe('wall')
    if (hit?.kind !== 'wall') return
    expect(hit.surface).toBe('right')
    advance(ball, hit.t)
    reflectWall(ball, hit.surface)
    expect(ball.vx).toBeCloseTo(-4)
    expect(ball.vz).toBeCloseTo(0)
    expect(speed(ball)).toBeCloseTo(before)
    expect(ball.x).toBeLessThanOrEqual(limits.right + 1e-6)
  })

  it('keeps a shallow angle symmetric about the wall normal', () => {
    const limits = courtLimits()
    const ball: BallBody = { x: 6, z: -1, vx: 2, vz: 0.45 }
    const hit = nextContact(ball, 8)
    expect(hit?.kind).toBe('wall')
    if (hit?.kind !== 'wall') return
    expect(hit.surface).toBe('right')
    advance(ball, hit.t)
    reflectWall(ball, hit.surface)
    expect(ball.vx).toBeCloseTo(-2)
    expect(ball.vz).toBeCloseTo(0.45)
    expect(ball.x).toBeLessThanOrEqual(limits.right + 1e-6)
  })

  it('reverses both horizontal components once at a corner', () => {
    const limits = courtLimits()
    const ball: BallBody = { x: limits.right - 0.2, z: limits.far + 0.2, vx: 4, vz: -4 }
    const before = speed(ball)
    const hit = nextContact(ball, 1)
    expect(hit?.kind).toBe('corner')
    if (hit?.kind !== 'corner') return
    advance(ball, hit.t)
    reflectCorner(ball)
    expect(ball.vx).toBeCloseTo(-4)
    expect(ball.vz).toBeCloseTo(4)
    expect(speed(ball)).toBeCloseTo(before)
    const again = nextContact(ball, 0.05)
    expect(again).toBeNull()
  })

  it('does not let a fast ball skip a wall', () => {
    const limits = courtLimits()
    const ball: BallBody = { x: limits.right - 0.02, z: -6, vx: 400, vz: 0 }
    const hit = nextContact(ball, 1)
    expect(hit?.kind).toBe('wall')
    if (hit?.kind !== 'wall') return
    advance(ball, hit.t)
    reflectWall(ball, hit.surface)
    expect(ball.vx).toBeLessThan(0)
    expect(ball.x).toBeLessThanOrEqual(limits.right + 1e-4)
    expect(ball.x).toBeGreaterThan(0)
  })

  it('meets the shield before a wall on a straight return', () => {
    const ball: BallBody = { x: 0, z: -12, vx: 0, vz: 6 }
    const hit = nextContact(ball, 3)
    expect(hit?.kind).toBe('shield')
    if (hit?.kind !== 'shield') return
    expect(hit.z).toBeCloseTo(-COURT.shieldRadius, 2)
    advance(ball, hit.t)
    reflectShield(ball)
    expect(ball.vz).toBeLessThan(0)
  })
})
