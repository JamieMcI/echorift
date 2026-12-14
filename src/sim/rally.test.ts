import { describe, expect, it } from 'vitest'
import { COURT } from '../tuning'
import { headingOf } from './court'
import { createRally, stepRally, type Fireball, type RallyInput, type RallyState } from './rally'

function idle(over: Partial<RallyInput> = {}): RallyInput {
  return { aimHeadingDeg: 0, catchArmed: false, release: false, gripValid: false, ...over }
}

function quiet(state: RallyState): void {
  state.spawnIndex = 99
}

function ball(partial: Partial<Fireball> & Pick<Fireball, 'id' | 'x' | 'z' | 'vx' | 'vz'>): Fireball {
  return {
    color: 0xff9a3c,
    trail: [],
    edgeSide: null,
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
    state.held = { id: 'amber', color: 0xff9a3c }
    stepRally(state, 0.05, idle({ release: true, gripValid: true, aimHeadingDeg: 0 }))
    expect(state.held).toBeNull()
    const thrown = state.balls.find((item) => item.id === 'amber')
    expect(thrown).toBeTruthy()
    expect(thrown && headingOf(thrown.x, thrown.z)).toBeCloseTo(0, 0)
    expect(thrown && thrown.vz).toBeLessThan(0)
    expect(thrown && Math.hypot(thrown.vx, thrown.vz)).toBeCloseTo(COURT.throwSpeed)
  })

  it('lets a second ball through an occupied shield', () => {
    const state = createRally()
    quiet(state)
    state.held = { id: 'amber', color: 0xff9a3c }
    state.balls.push(ball({ id: 'blue', x: 0, z: -10, vx: 0, vz: 6, color: 0x8eb7ff }))
    stepRally(state, 1.2, idle({ catchArmed: true }))
    const blue = state.balls.find((item) => item.id === 'blue')
    expect(state.held?.id).toBe('amber')
    expect(blue?.vz).toBeGreaterThan(0)
    expect(blue && blue.z).toBeGreaterThan(-COURT.shieldRadius)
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
    const late = state.balls.find((item) => item.id === 'late')
    expect(late?.vz).toBeGreaterThan(0)
  })

  it('does not throw after a cancelled grip', () => {
    const state = createRally()
    quiet(state)
    state.held = { id: 'amber', color: 0xff9a3c }
    stepRally(state, 0.05, idle({ release: true, gripValid: false }))
    expect(state.held?.id).toBe('amber')
    expect(state.balls).toHaveLength(0)
  })

  it('hits the target directly and off the side wall', () => {
    const direct = createRally()
    quiet(direct)
    direct.held = { id: 'amber', color: 0xff9a3c }
    stepRally(direct, 0.05, idle({ release: true, gripValid: true, aimHeadingDeg: 0 }))
    for (let i = 0; i < 240; i += 1) stepRally(direct, 1 / 60, idle())
    expect(direct.targetHits).toBeGreaterThan(0)

    const bank = createRally()
    quiet(bank)
    bank.held = { id: 'amber', color: 0xff9a3c }
    stepRally(bank, 0.05, idle({ release: true, gripValid: true, aimHeadingDeg: 30 }))
    for (let i = 0; i < 300; i += 1) stepRally(bank, 1 / 60, idle())
    expect(bank.targetHits).toBeGreaterThan(0)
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
    state.held = { id: 'amber', color: 0xff9a3c }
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
