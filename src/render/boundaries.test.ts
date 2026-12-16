import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { degToRad } from '../angles'
import { COURT_HEIGHT, GUARD_RADIUS, SHIELD_ANGLE, createFourCorners } from '../sim/fourCorners'
import { COURT } from '../tuning'
import { floorPose } from './groundFilm'
import { createCanopy } from './canopy'

describe('Court boundaries', () => {
  it('rests the rim on the stone and preserves the free pose above it', () => {
    const radius = GUARD_RADIUS*Math.tan(degToRad(SHIELD_ANGLE/2))
    for (let angle=-30; angle<=82; angle++) {
      const pitch = degToRad(angle)
      const { height, climb, press, sink } = floorPose(pitch,radius)
      const rim = THREE.MathUtils.lerp(-1+.49*press,-.48,sink)*radius
      expect(height+rim*Math.cos(climb)).toBeGreaterThan(0)
      if (angle >= 0) {
        expect(press).toBe(0)
        expect(climb).toBe(pitch)
        expect(height).toBeCloseTo(COURT.ballAltitude+GUARD_RADIUS*Math.sin(pitch))
      }
    }
    expect(floorPose(degToRad(-12),radius).press).toBeCloseTo(1)
    expect(floorPose(degToRad(-30),radius).sink).toBe(1)
  })

  it('tracks two ceiling lights and clears them on catch or mode change', () => {
    const canopy = createCanopy(new THREE.Shape())
    const state = createFourCorners()
    state.elevated = true
    state.elapsed = 5
    state.balls = [0,1].map(id => ({id, p:{x:id,z:3}, y:COURT_HEIGHT-.34,
      v:{x:0,z:0}, vy:8, trail:[], owner:null}))
    canopy.update(state,false)
    const { orbs, time } = canopy.mesh.material.uniforms
    expect(orbs.value[1]).toMatchObject({x:1,y:-3,w:1})
    expect(time.value).toBe(5)
    state.balls.pop()
    state.balls[0].y = COURT.ballAltitude
    canopy.update(state,true)
    expect(orbs.value.map((o: THREE.Vector4) => o.w)).toEqual([0,0])
    expect(time.value).toBe(0)
    state.elevated = false
    canopy.update(state,false)
    expect(canopy.mesh.visible).toBe(false)
  })
})
