import { afterEach, expect, it, vi } from 'vitest'
import { shortestDelta } from '../angles'
import { createLook } from './look'

afterEach(() => vi.unstubAllGlobals())

it('uses the latest raw pose for both axes and keeps it on subsequent sensor events', () => {
  const phone = Object.assign(new EventTarget(), {
    DeviceOrientationEvent: Event, matchMedia: () => ({ matches: true }),
    setTimeout: () => 1, clearTimeout: () => {},
  })
  vi.stubGlobal('window', phone)
  vi.stubGlobal('document', new EventTarget())
  const look = createLook({
    stage: new EventTarget() as HTMLElement, onNeedPointer: vi.fn(), onHideHint: vi.fn(),
  })
  const sample = (alpha: number, beta: number) =>
    phone.dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha, beta, gamma: 0 }))
  look.start()
  sample(0, 40)
  sample(60, 80)
  expect(look.aim.pitchDeg).toBe(look.aim.pitchLimitDeg)
  expect(Math.abs(shortestDelta(0, look.aim.headingDeg))).toBeGreaterThan(45)
  look.recenter()
  expect(look.aim).toMatchObject({ headingDeg: 0, pitchDeg: 0 })
  sample(60, 80)
  expect(look.aim).toMatchObject({ headingDeg: 0, pitchDeg: 0 })
  sample(55, 74)
  expect(look.aim.headingDeg).toBeCloseTo(5)
  expect(look.aim.pitchDeg).toBeCloseTo(-6)
  look.recenter()
  sample(55, 74)
  expect(look.aim).toMatchObject({ headingDeg: 0, pitchDeg: 0 })
})
