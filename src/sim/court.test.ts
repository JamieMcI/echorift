import { describe, expect, it } from 'vitest'
import { COURT, FORTRESS } from '../tuning'
import {
  advance,
  courtLimits,
  nextContact,
  reflectCorner,
  reflectFaces,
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

  it('reverses floor, ceiling, and a combined corner once each', () => {
    const falling: BallBody = { x: 0, y: 1, z: -8, vx: 0, vy: -3, vz: 0 }
    const floor = nextContact(falling, 1, true)
    expect(floor?.kind).toBe('wall')
    if (floor?.kind !== 'wall') return
    expect(floor.surface).toBe('floor')
    advance(falling, floor.t)
    reflectWall(falling, floor.surface)
    expect(falling.vy).toBeGreaterThan(0)
    expect(falling.y).toBeGreaterThanOrEqual(COURT.ballRadius - 1e-6)

    const rising: BallBody = { x: 0, y: 2, z: -8, vx: 0, vy: 4, vz: 0 }
    const ceiling = nextContact(rising, 1, true)
    expect(ceiling?.kind).toBe('wall')
    if (ceiling?.kind !== 'wall') return
    expect(ceiling.surface).toBe('ceiling')
    advance(rising, ceiling.t)
    reflectWall(rising, ceiling.surface)
    expect(rising.vy).toBeLessThan(0)
    expect(rising.y).toBeLessThanOrEqual(FORTRESS.ceiling - COURT.ballRadius + 1e-6)

    const limits = courtLimits()
    const corner: BallBody = {
      x: limits.right - 0.15,
      y: COURT.ballRadius + 0.15,
      z: -6,
      vx: 4,
      vy: -4,
      vz: 0,
    }
    const hit = nextContact(corner, 1, true)
    expect(hit?.kind).toBe('corner')
    if (hit?.kind !== 'corner') return
    advance(corner, hit.t)
    reflectFaces(corner, hit.surfaces)
    expect(corner.vx).toBeLessThan(0)
    expect(corner.vy).toBeGreaterThan(0)
    expect(corner.vz).toBeCloseTo(0)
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
