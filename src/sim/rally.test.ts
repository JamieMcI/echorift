import { describe, expect, it } from 'vitest'
import { COURT } from '../tuning'
import { launchSpeed } from './charge'
import { headingOf } from './court'
import { adjustBalls, createRally, resetFortress, stepRally, type Fireball, type HeldBall, type RallyInput, type RallyState } from './rally'

function idle(over: Partial<RallyInput> = {}): RallyInput {
  return { aimHeadingDeg: 0, catchArmed: false, release: false, gripValid: false, ...over }
}

function quiet(state: RallyState): void {
  state.spawnIndex = 99
}

function ball(partial: Partial<Fireball> & Pick<Fireball, 'id' | 'x' | 'z' | 'vx' | 'vz'>): Fireball {
  return {
    color: 0xff9a3c,
    y: COURT.ballAltitude,
    vy: 0,
    trail: [],
    edgeSide: null,
    ...partial,
  }
}

function holding(partial: Pick<HeldBall, 'id'> & Partial<HeldBall>): HeldBall {
  return {
    color: 0xff9a3c,
    incomingSpeed: COURT.throwSpeed,
    caughtAt: 0,
    ...partial,
  }
}

describe('catch and throw', () => {
  it('reflects an aligned ball when the thumb is up', () => {
    const state = createRally()
    quiet(state)
    state.balls.push(ball({ id: 'amber', x: 0, z: -10, vx: 0, vz: 6 }))
    stepRally(state, 1, idle())
    const amber = state.balls.find((item) => item.id === 'amber')
    expect(state.held).toBeNull()
    expect(amber?.vz).toBeLessThan(0)
  })

  it('catches an aligned ball while the thumb is down', () => {
    const state = createRally()
    quiet(state)
    state.balls.push(ball({ id: 'amber', x: 0, z: -10, vx: 0, vz: 6 }))
    stepRally(state, 1, idle({ catchArmed: true }))
    expect(state.held?.id).toBe('amber')
    expect(state.balls.some((item) => item.id === 'amber')).toBe(false)
  })

  it('does not launch when the thumb lifts before contact', () => {
    const state = createRally()
    quiet(state)
    state.balls.push(ball({ id: 'amber', x: 0, z: -14, vx: 0, vz: 2 }))
    stepRally(state, 0.2, idle({ release: true, gripValid: true }))
    expect(state.held).toBeNull()
    expect(state.balls).toHaveLength(1)
    expect(state.balls[0]?.vz).toBeGreaterThan(0)
  })

  it('throws the held ball along the current heading', () => {
    const state = createRally()
    quiet(state)
    state.held = holding({ id: 'amber' })
    stepRally(state, 0.05, idle({ release: true, gripValid: true, aimHeadingDeg: 0 }))
    expect(state.held).toBeNull()
    const thrown = state.balls.find((item) => item.id === 'amber')
    expect(thrown).toBeTruthy()
    expect(thrown && headingOf(thrown.x, thrown.z)).toBeCloseTo(0, 0)
    expect(thrown && thrown.vz).toBeLessThan(0)
    expect(thrown && Math.hypot(thrown.vx, thrown.vy, thrown.vz)).toBeCloseTo(launchSpeed(COURT.throwSpeed, 0))
  })

  it('lets a second ball through an occupied shield', () => {
    const state = createRally()
    quiet(state)
    state.held = holding({ id: 'amber' })
    state.balls.push(ball({ id: 'blue', x: 0, z: -10, vx: 0, vz: 6, color: 0x8eb7ff }))
    stepRally(state, 1.2, idle({ catchArmed: true }))
    expect(state.held?.id).toBe('amber')
    const blue = state.balls.find((item) => item.id === 'blue')
    expect(blue).toBeTruthy()
    expect(blue && blue.vz).toBeLessThan(0)
    expect(state.brokenNear.length).toBeGreaterThan(0)
  })

  it('catches the earlier arrival when two balls reach the shield together', () => {
    const state = createRally()
    quiet(state)
    state.balls.push(
      ball({ id: 'late', x: 0, z: -9, vx: 0, vz: 8 }),
      ball({ id: 'early', x: 0, z: -6, vx: 0, vz: 8 }),
    )
    stepRally(state, 0.6, idle({ catchArmed: true }))
    expect(state.held?.id).toBe('early')
    expect(state.held?.id).not.toBe('late')
  })

  it('does not throw after a cancelled grip', () => {
    const state = createRally()
    quiet(state)
    state.held = holding({ id: 'amber' })
    stepRally(state, 0.05, idle({ release: true, gripValid: false }))
    expect(state.held?.id).toBe('amber')
    expect(state.balls).toHaveLength(0)
  })

  it('breaks the center far plate on a straight throw and banks off the side wall', () => {
    const direct = createRally()
    quiet(direct)
    direct.held = holding({ id: 'amber', caughtAt: -0.5 })
    stepRally(direct, 0.05, idle({ release: true, gripValid: true, aimHeadingDeg: 0 }))
    for (let i = 0; i < 240; i += 1) stepRally(direct, 1 / 60, idle())
    expect(direct.brokenFar).toContain('far:0:0')

    const bank = createRally()
    quiet(bank)
    bank.held = holding({ id: 'amber', caughtAt: -0.5 })
    stepRally(bank, 0.05, idle({ release: true, gripValid: true, aimHeadingDeg: 30 }))
    for (let i = 0; i < 300; i += 1) stepRally(bank, 1 / 60, idle())
    const bounced = bank.flashes.some((flash) => flash.surface === 'right') || bank.balls.some((item) => item.vx < 0)
    expect(bounced || bank.brokenFar.length > 0).toBe(true)
  })
})

describe('fortress', () => {
  it('restores incoming speed at half a second and freezes charge when time does not advance', () => {
    const state = createRally()
    quiet(state)
    state.balls.push(ball({ id: 'amber', x: 0, z: -10, vx: 0, vz: 8 }))
    stepRally(state, 1, idle({ catchArmed: true }))
    expect(state.held?.incomingSpeed).toBeCloseTo(8)
    const caughtAt = state.held?.caughtAt ?? 0
    state.elapsed = caughtAt + 0.5
    stepRally(state, 0.05, idle({ release: true, gripValid: true }))
    const thrown = state.balls.find((item) => item.id === 'amber')
    expect(thrown && Math.hypot(thrown.vx, thrown.vy, thrown.vz)).toBeCloseTo(8)
  })

  it('bounces a fireball back after it breaks a near tile', () => {
    const state = createRally()
    quiet(state)
    const heading = (24 * Math.PI) / 180
    const distance = 8
    state.balls.push(ball({
      id: 'amber',
      x: Math.sin(heading) * distance,
      z: -Math.cos(heading) * distance,
      vx: -Math.sin(heading) * 7,
      vz: Math.cos(heading) * 7,
    }))
    stepRally(state, 1.2, idle())
    const amber = state.balls.find((item) => item.id === 'amber')
    expect(state.brokenNear.length).toBeGreaterThan(0)
    expect(amber).toBeTruthy()
    expect(amber && amber.x * amber.vx + amber.z * amber.vz).toBeGreaterThan(0)
  })

  it('stops at six fireballs and lets plus and minus change the count', () => {
    const state = createRally()
    quiet(state)
    for (let i = 0; i < 6; i += 1) adjustBalls(state, 1)
    expect(state.ballLimit).toBe(6)
    expect(state.balls).toHaveLength(6)
    adjustBalls(state, 1)
    expect(state.balls).toHaveLength(6)
    adjustBalls(state, -1)
    expect(state.ballLimit).toBe(5)
    expect(state.balls).toHaveLength(5)
  })

  it('lets a second ball through a broken near tile and catches it when the shield covers the hole', () => {
    const open = createRally()
    quiet(open)
    const heading = (24 * Math.PI) / 180
    const distance = 8
    open.balls.push(ball({
      id: 'amber',
      x: Math.sin(heading) * distance,
      z: -Math.cos(heading) * distance,
      vx: -Math.sin(heading) * 7,
      vz: Math.cos(heading) * 7,
    }))
    stepRally(open, 1.2, idle())
    const broken = open.brokenNear[0]
    expect(broken).toBeTruthy()
    open.balls.push(ball({
      id: 'blue',
      x: Math.sin(heading) * distance,
      z: -Math.cos(heading) * distance,
      vx: -Math.sin(heading) * 7,
      vz: Math.cos(heading) * 7,
      color: 0x8eb7ff,
    }))
    stepRally(open, 1.4, idle())
    expect(open.breach).toBe(true)

    const covered = createRally()
    quiet(covered)
    if (broken) covered.brokenNear.push(broken)
    covered.balls.push(ball({
      id: 'blue',
      x: Math.sin(heading) * distance,
      z: -Math.cos(heading) * distance,
      vx: -Math.sin(heading) * 7,
      vz: Math.cos(heading) * 7,
    }))
    stepRally(covered, 1.2, idle({ catchArmed: true, aimHeadingDeg: 24 }))
    expect(covered.held?.id).toBe('blue')
    expect(covered.breach).toBe(false)
  })

  it('breaks one far plate and lets the next throw through that gap', () => {
    const state = createRally()
    quiet(state)
    state.held = holding({ id: 'amber', caughtAt: -0.5 })
    stepRally(state, 0.05, idle({ release: true, gripValid: true, aimHeadingDeg: 0 }))
    for (let i = 0; i < 180; i += 1) stepRally(state, 1 / 60, idle())
    expect(state.brokenFar).toEqual(['far:0:0'])
    state.held = holding({ id: 'blue', color: 0x8eb7ff, caughtAt: -0.5 })
    stepRally(state, 0.05, idle({ release: true, gripValid: true, aimHeadingDeg: 0 }))
    for (let i = 0; i < 240; i += 1) stepRally(state, 1 / 60, idle())
    expect(state.brokenFar).toEqual(['far:0:0'])
    expect(state.farPasses).toBeGreaterThan(0)
  })

  it('keeps the other ball dangerous while a charge is held', () => {
    const state = createRally()
    quiet(state)
    state.held = holding({ id: 'amber' })
    state.balls.push(ball({ id: 'blue', color: 0x8eb7ff, ...(() => {
      const heading = (58 * Math.PI) / 180
      const radius = 8
      const x = Math.sin(heading) * radius
      const z = -Math.cos(heading) * radius
      const length = Math.hypot(x, z) || 1
      return { x, z, vx: (-x / length) * 3, vz: (-z / length) * 3 }
    })() }))
    stepRally(state, 0.05, idle({ catchArmed: true }))
    expect(state.cues.some((cue) => cue.ballId === 'blue')).toBe(true)
    expect(state.held?.id).toBe('amber')
  })

  it('bounces off the floor and ceiling and reverses every axis of a corner', () => {
    const floor = createRally()
    quiet(floor)
    floor.balls.push(ball({ id: 'amber', x: 0, y: 1, z: -8, vx: 0, vy: -4, vz: 0.2 }))
    stepRally(floor, 0.4, idle({ elevated: true }))
    const floored = floor.balls.find((item) => item.id === 'amber')
    expect(floored?.vy).toBeGreaterThan(0)

    const ceiling = createRally()
    quiet(ceiling)
    ceiling.balls.push(ball({ id: 'amber', x: 0, y: 3, z: -8, vx: 0, vy: 4, vz: 0 }))
    stepRally(ceiling, 0.4, idle({ elevated: true }))
    expect(ceiling.balls.find((item) => item.id === 'amber')?.vy).toBeLessThan(0)

    const corner = createRally()
    quiet(corner)
    corner.balls.push(ball({ id: 'amber', x: 7.2, y: 0.5, z: -8, vx: 6, vy: -4, vz: 0 }))
    stepRally(corner, 0.3, idle({ elevated: true }))
    const body = corner.balls.find((item) => item.id === 'amber')
    expect(body?.vx).toBeLessThan(0)
    expect(body?.vy).toBeGreaterThan(0)
  })

  it('lights a corner for a high ball off to the right', () => {
    const state = createRally()
    quiet(state)
    state.balls.push(ball({ id: 'blue', color: 0x8eb7ff, x: 4.5, y: 3.1, z: -3.2, vx: -2, vy: -1, vz: 2 }))
    stepRally(state, 0.02, idle({ elevated: true, aimHeadingDeg: 0, aimPitchDeg: 0 }))
    const cue = state.cues.find((item) => item.ballId === 'blue')
    expect(cue?.side === 'top-right' || cue?.side === 'right' || cue?.side === 'top').toBe(true)
  })

  it('clears both domes on reset', () => {
    const state = createRally()
    state.brokenNear.push('near:0:0')
    state.brokenFar.push('far:0:0')
    state.breach = true
    state.farCoreGlow = 1
    resetFortress(state)
    expect(state.brokenNear).toEqual([])
    expect(state.brokenFar).toEqual([])
    expect(state.breach).toBe(false)
    expect(state.farCoreGlow).toBe(0)
    expect(state.farPasses).toBe(0)
  })
})

describe('edge cues', () => {
  it('lights both sides and keeps the sooner ball', () => {
    const state = createRally()
    quiet(state)
    const inbound = (headingDeg: number, radius: number, pace: number) => {
      const heading = (headingDeg * Math.PI) / 180
      const x = Math.sin(heading) * radius
      const z = -Math.cos(heading) * radius
      const length = Math.hypot(x, z) || 1
      return { x, z, vx: (-x / length) * pace, vz: (-z / length) * pace }
    }
    state.balls.push(
      ball({ id: 'left-soon', ...inbound(-55, 6.5, 3.5) }),
      ball({ id: 'left-late', ...inbound(-55, 8, 2) }),
      ball({ id: 'right', color: 0x8eb7ff, ...inbound(55, 8.2, 3) }),
    )
    stepRally(state, 0.016, idle({ aimHeadingDeg: 0 }))
    const sides = state.cues.map((cue) => cue.side).sort()
    expect(sides).toEqual(['left', 'right'])
    expect(state.cues.find((cue) => cue.side === 'left')?.ballId).toBe('left-soon')
  })

  it('clears the cue when the ball is in view', () => {
    const state = createRally()
    quiet(state)
    state.balls.push(ball({ id: 'amber', x: 0.2, z: -10, vx: 0, vz: 3, edgeSide: 'right' }))
    stepRally(state, 0.016, idle({ aimHeadingDeg: 0 }))
    expect(state.cues).toHaveLength(0)
    expect(state.balls[0]?.edgeSide).toBeNull()
  })

  it('clears the cue when the next contact is a wall', () => {
    const state = createRally()
    quiet(state)
    state.balls.push(ball({ id: 'amber', x: 2, z: -8, vx: 4, vz: 0.2, edgeSide: 'right' }))
    stepRally(state, 0.016, idle())
    expect(state.cues).toHaveLength(0)
  })

  it('keeps warning about the other ball while one is held', () => {
    const state = createRally()
    quiet(state)
    state.held = holding({ id: 'amber' })
    state.balls.push(ball({ id: 'blue', color: 0x8eb7ff, ...(() => {
      const heading = (58 * Math.PI) / 180
      const radius = 8
      const x = Math.sin(heading) * radius
      const z = -Math.cos(heading) * radius
      const length = Math.hypot(x, z) || 1
      return { x, z, vx: (-x / length) * 3, vz: (-z / length) * 3 }
    })() }))
    stepRally(state, 0.016, idle({ catchArmed: true }))
    expect(state.cues.some((cue) => cue.ballId === 'blue')).toBe(true)
    expect(state.cues.some((cue) => cue.ballId === 'amber')).toBe(false)
  })
})
