import * as THREE from 'three'
import { degToRad } from '../angles'
import { chargeRatio } from '../sim/charge'
import {
  BALL_COLORS, COURT_HEIGHT, GUARD_RADIUS, PERIMETER, SEATS, SHIELD_ANGLE,
  TILE_COUNT, direction, threatFor, tileHeading, type FourCorners,
} from '../sim/fourCorners'
import { COURT, FORTRESS } from '../tuning'
import { observatory } from './observatory'
import { createArmor } from './armor'
import { createLens } from './lens'
import { createFireTrail } from './fireTrail'
import { createBankRipples } from './bankRipple'

const ALT = COURT.ballAltitude
// A threatened tile should be readable with time to place a 20° shield.
const TILE_WARNING_LEAD = 1.65

export function createFourCornersView() {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x0b1221)
  scene.add(new THREE.HemisphereLight(0xcbdfff, 0x333651, 1.6))
  const key = new THREE.DirectionalLight(0xffd4b2, 1.6)
  key.position.set(-5, 15, -15)
  scene.add(key)

  const outline = new THREE.Shape(PERIMETER.map(({ x, z }) => new THREE.Vector2(x, -z)))
  const environment = observatory(scene, outline)
  const ceiling = new THREE.Mesh(new THREE.ShapeGeometry(outline), new THREE.MeshBasicMaterial({
    color: 0x7f9cb8, transparent: true, opacity: 0.035, side: THREE.DoubleSide, depthWrite: false,
  }))
  ceiling.rotation.x = -Math.PI / 2
  ceiling.position.y = COURT_HEIGHT
  scene.add(ceiling)
  const railMaterial = new THREE.MeshStandardMaterial({ color: 0xba7842, roughness: 0.35, metalness: 0.42 })
  const bankMaterial = new THREE.MeshBasicMaterial({ color: 0xba8344, toneMapped: false })
  const bronze = new THREE.MeshBasicMaterial({ color: 0xffb859 })
  const wallMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x6385b1, roughness: 0.4, metalness: 0.15, transparent: true,
    opacity: 0.09, depthWrite: false, side: THREE.DoubleSide,
  })
  const walls = PERIMETER.map((a, i) => {
    const b = PERIMETER[(i + 1) % PERIMETER.length]!
    const span = Math.hypot(b.x - a.x, b.z - a.z)
    const group = new THREE.Group()
    group.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2)
    group.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x)
    scene.add(group)
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(span, COURT_HEIGHT), wallMaterial)
    wall.position.y = COURT_HEIGHT / 2
    group.add(wall)
    // The endpoint of each side meets the clipped corner, whose back is sealed by the boundary.
    for (const y of [0.045, COURT_HEIGHT]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(span, 0.065, 0.09), y < 1 ? bronze : railMaterial)
      rail.position.y = y
      group.add(rail)
    }
    const bank = new THREE.Mesh(new THREE.BoxGeometry(span, 0.028, 0.045), bankMaterial)
    bank.position.y = ALT
    group.add(bank)
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, COURT_HEIGHT, 0.11), railMaterial)
    post.position.set(-span / 2, COURT_HEIGHT / 2, 0)
    group.add(post)
    return wall
  })
  const updateBanks = createBankRipples(walls, ceiling)

  const guardSize = GUARD_RADIUS * Math.tan(degToRad(SHIELD_ANGLE / 2))
  const localLens = createLens(guardSize)
  const halo = (() => {
    const size = 64
    const data = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4
        const distance = Math.hypot(x - 31.5, y - 31.5) / 31.5
        data.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - distance) ** 3)], i)
      }
    }
    const texture = new THREE.DataTexture(data, size, size)
    texture.magFilter = THREE.LinearFilter
    texture.needsUpdate = true
    return texture
  })()
  const seats = SEATS.map((seat, index) => {
    const root = new THREE.Group()
    root.position.set(seat.center.x, 0, seat.center.z)
    scene.add(root)
    const shell = new THREE.Group()
    root.add(shell)
    const armor = createArmor(index, environment.grainMap, halo)
    const tiles = Array.from({ length: TILE_COUNT }, (_, tile) => {
      return Array.from({ length: 3 }, (_, row) => {
        const mesh = armor.plate(tile, row)
        shell.add(mesh)
        return mesh
      })
    })
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 0.22, 32),
      new THREE.MeshStandardMaterial({ color: 0x293547, metalness: 0.5, roughness: 0.32 }))
    plinth.position.y = 0.11
    root.add(plinth)
    armor.core.position.y = ALT
    root.add(armor.core)
    const shield = new THREE.Group()
    if (index === 0) {
      shield.add(localLens.lens)
      armor.core.visible = plinth.visible = false
    } else {
      shield.add(new THREE.Mesh(new THREE.CircleGeometry(guardSize, 48), new THREE.MeshBasicMaterial({
        color: seat.color, transparent: true, opacity: 0.085, depthWrite: false, side: THREE.DoubleSide,
      })))
      shield.add(new THREE.Mesh(new THREE.RingGeometry(guardSize * 0.96, guardSize, 48),
        new THREE.MeshBasicMaterial({ color: seat.color, side: THREE.DoubleSide })))
    }
    root.add(shield)
    return { tiles, armor, shield }
  })

  const orbGeo = new THREE.IcosahedronGeometry(COURT.ballRadius, 1)
  const orbs = Array.from({ length: 2 }, () => {
    const mesh = new THREE.Mesh(orbGeo, new THREE.ShaderMaterial({
      uniforms: { tint: { value: new THREE.Color() }, time: { value: 0 } },
      vertexShader: `
        varying vec3 facing, surface;
        void main() {
          surface = position;
          facing = normalMatrix * normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        }
      `,
      fragmentShader: `
        varying vec3 facing, surface;
        uniform vec3 tint;
        uniform float time;
        void main() {
          float face = max(0.,normalize(facing).z);
          float flicker = .5+.5*sin(32.*surface.y+time*3.+sin(28.*surface.x-time*4.));
          float heat = smoothstep(.89,.995,face+.025*flicker);
          vec3 light = tint*(.85+.42*flicker)+vec3(.8,.78,.55)*heat;
          gl_FragColor = vec4(light,1.);
          #include <colorspace_fragment>
        }
      `,
    }))
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: halo, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }))
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), new THREE.MeshBasicMaterial({
      map: halo, transparent: true, blending: THREE.AdditiveBlending, opacity: 0.48, depthWrite: false,
    }))
    pool.rotation.x = -Math.PI / 2
    const trail = createFireTrail()
    scene.add(mesh, glow, pool, trail.mesh)
    return { mesh, glow, pool, trail }
  })
  const impact = new THREE.Sprite(new THREE.SpriteMaterial({
    map: halo, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }))
  scene.add(impact)

  return {
    scene,
    update(state: FourCorners, camera: THREE.Camera, effects: { instability: number }) {
      environment.update(camera, state.corners.map(c => c.alive), state.elapsed)
      const threat = threatFor(state, 0)
      seats.forEach(({ tiles, armor, shield }, index) => {
        const corner = state.corners[index]!
        const aim = direction(corner.aim)
        const pitch = state.elevated ? corner.pitch : 0
        const climb = degToRad(pitch)
        const charge = corner.held ? chargeRatio(state.elapsed - corner.held.since) : 0
        if (index === 0) {
          localLens.charge.value = charge
          localLens.instability.value = effects.instability
          localLens.time.value = state.elapsed
        }
        const remaining = index === 0 && threat ? Math.max(0, 1 - threat.hit.t / TILE_WARNING_LEAD) : 0
        const anticipation = Math.sqrt(remaining)
        shield.visible = corner.alive
        shield.position.set(
          aim.x * GUARD_RADIUS * Math.cos(climb),
          ALT + GUARD_RADIUS * Math.sin(climb),
          aim.z * GUARD_RADIUS * Math.cos(climb),
        )
        shield.rotation.order = 'YXZ'
        shield.rotation.y = Math.atan2(aim.x, aim.z)
        shield.rotation.x = -climb
        armor.update(state.elapsed, corner.alive)
        tiles.forEach((stack, tile) => stack.forEach((mesh, row) => {
          mesh.visible = !corner.broken.has(tile) && corner.alive
          const warning = index === 0 && threat?.hit.tile === tile ? anticipation / (1 + 5*row) : 0
          const normal = direction(tileHeading(index, tile))
          const spread = Math.max(0, aim.x * normal.x + aim.z * normal.z) ** 12
          const warmth = charge * 0.32 * spread / (row + 1)
          mesh.material.uniforms.warning.value = warning
          mesh.material.uniforms.warmth.value = warmth
        }))
      })
      ceiling.visible = state.elevated
      updateBanks(state)
      const items = state.balls.map((ball) => ({
        ball, p: ball.p, y: ball.y ?? ALT, scale: 1, glow: 0.66,
      }))
      state.corners.forEach(({ held, aim, pitch }, i) => {
        if (!held) return
        const center = SEATS[i]!.center
        const forward = direction(aim)
        const distance = GUARD_RADIUS + FORTRESS.orbClearance
        const climb = state.elevated ? degToRad(pitch) : 0
        const charge = chargeRatio(state.elapsed - held.since)
        const p = { x: center.x + forward.x * distance * Math.cos(climb), z: center.z + forward.z * distance * Math.cos(climb) }
        const y = ALT + distance * Math.sin(climb)
        items.push({ ball: { ...held.ball, trail: [] }, p, y, scale: 0.57 + 0.46 * charge, glow: 0.41 + charge * 0.36 })
      })
      orbs.forEach(({ mesh, glow, pool, trail }, i) => {
        const item = items[i]
        mesh.visible = glow.visible = pool.visible = trail.mesh.visible = Boolean(item)
        if (!item) {
          environment.orb(i, mesh.position, 0)
          return
        }
        const color = BALL_COLORS[item.ball.id % 2]!
        mesh.material.uniforms.tint.value.setHex(item.ball.id % 2 ? 0x448bff : 0xff7908)
        mesh.material.uniforms.time.value = state.elapsed
        mesh.rotation.set(state.elapsed*1.6, state.elapsed*2, 0)
        mesh.position.set(item.p.x, item.y, item.p.z)
        environment.orb(i, mesh.position, color)
        mesh.scale.setScalar(item.scale)
        glow.material.color.setHex(color)
        glow.material.opacity = item.glow
        glow.position.copy(mesh.position)
        glow.scale.setScalar(item.scale * 2.5)
        pool.material.color.setHex(color)
        pool.position.set(item.p.x, 0.018, item.p.z)
        trail.update(item.ball.trail, mesh.position, camera, color, state.elapsed)
      })
      const age = state.impact ? state.elapsed - state.impact.since : Infinity
      impact.visible = age < 0.24
      if (state.impact && impact.visible) {
        impact.position.set(state.impact.p.x, state.impact.y, state.impact.p.z)
        impact.material.color.setHex(state.impact.color)
        impact.material.opacity = 1 - age / 0.24
        impact.scale.setScalar(1.4 + age * 3)
      }
    },
  }
}
