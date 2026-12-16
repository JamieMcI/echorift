import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { shortestDelta } from '../angles'
import { breathPhase } from '../breath'
import { createFourCorners, heading, TILE_ANGLE, TILE_COUNT, tileHeading } from '../sim/fourCorners'
import { lifeAt } from './life'
import { createArmor } from './armor'

function armor(seat: number) {
  return createArmor(seat, { value: new THREE.Texture() }, new THREE.Texture())
}

describe('Living Seed', () => {
  it('keeps every overlapping scale inside its damage sector', () => {
    let widest = 0
    for (let seat = 0; seat < 4; seat++) {
      const shell = armor(seat)
      for (let tile = 0; tile < TILE_COUNT; tile++) {
        for (let row = 0; row < 3; row++) {
          const points = shell.plate(tile,row).geometry.attributes.position
          for (let i = 0; i < points.count; i++) {
            const angle = heading({ x: points.getX(i), z: points.getZ(i) })
            widest = Math.max(widest,Math.abs(shortestDelta(tileHeading(seat,tile),angle)))
          }
        }
      }
    }
    expect(widest).toBeLessThanOrEqual(TILE_ANGLE/2)
  })

  it('removes one set of branches per opening and restores them on reset', () => {
    const shell = armor(2)
    const visible = () => shell.core.children.filter(child => child.visible).length
    const intact = visible()
    const corner = createFourCorners().corners[2]
    corner.broken = new Set([0,4])
    shell.update(lifeAt(2,corner,3))
    expect(visible()).toBe(intact-2)
    corner.alive = false
    shell.update(lifeAt(2,corner,4))
    expect(visible()).toBe(1)
    shell.update(lifeAt(2,createFourCorners().corners[2],2))
    expect(visible()).toBe(intact)
  })

  it('reveals Blue below the eye, contracts on damage and stays anchored while turning', () => {
    const shell = armor(0)
    const blue = createFourCorners().corners[0]
    const seed = shell.core.children[0]
    shell.update(lifeAt(0,blue,3),0)
    expect(seed.visible).toBe(false)
    shell.update(lifeAt(0,blue,3),1)
    expect(seed.visible).toBe(true)
    expect(seed.position.y).toBeLessThan(.5)
    const { x,z } = seed.position
    const width = seed.scale.x
    blue.brokenAt.set(4,2.84)
    shell.update(lifeAt(0,blue,3),1,75)
    expect(seed.scale.x).toBeLessThan(width)
    expect(seed.position).toMatchObject({ x,z })
    expect(lifeAt(0,blue,3,true).contraction).toBe(0)
  })

  it('uses the same phase for seed and armor across repeated frames and resets', () => {
    const shell = armor(1)
    const uniforms = shell.plate(4,0).material.uniforms
    const seed = shell.core.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
    for (const elapsed of [0,1.5,1.5,4,0]) {
      shell.update(lifeAt(1,createFourCorners().corners[1],elapsed))
      expect(uniforms.phase.value).toBe(breathPhase(1,elapsed))
      expect(seed.material.uniforms.phase.value).toBe(uniforms.phase.value)
    }
  })
})
