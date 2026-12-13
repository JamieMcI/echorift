import { wrapDegrees } from '../angles'
import { LANDMARKS, WANDERER } from '../tuning'

export type BodyKind = 'landmark' | 'orbiter'

export type Body = {
  id: string
  kind: BodyKind
  headingDeg: number
  distance: number
  altitude: number
  degreesPerSecond: number
}

export type WorldState = {
  bodies: Body[]
  elapsed: number
}

export function createWorld(): WorldState {
  return {
    elapsed: 0,
    bodies: [
      ...LANDMARKS.map((landmark) => ({
        id: landmark.id,
        kind: 'landmark' as const,
        headingDeg: landmark.headingDeg,
        distance: landmark.distance,
        altitude: landmark.altitude,
        degreesPerSecond: 0,
      })),
      {
        id: WANDERER.id,
        kind: 'orbiter' as const,
        headingDeg: WANDERER.headingDeg,
        distance: WANDERER.distance,
        altitude: WANDERER.altitude,
        degreesPerSecond: WANDERER.degreesPerSecond,
      },
    ],
  }
}

export function stepWorld(state: WorldState, dtSeconds: number): void {
  for (const body of state.bodies) {
    if (body.kind !== 'orbiter') continue
    body.headingDeg = wrapDegrees(body.headingDeg + body.degreesPerSecond * dtSeconds)
  }
  state.elapsed += dtSeconds
}

export function headingsById(state: WorldState): Record<string, number> {
  const headings: Record<string, number> = {}
  for (const body of state.bodies) headings[body.id] = body.headingDeg
  return headings
}
