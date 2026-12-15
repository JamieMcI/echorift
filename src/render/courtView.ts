import * as THREE from 'three'
import { chargeRatio } from '../sim/charge'
import { defenseDirection } from '../sim/dome'
import { cueStrength, heldSeconds, type EdgeCue, type RallyState } from '../sim/rally'
import { COURT, FORTRESS } from '../tuning'

export type CourtView = {
  update: (rally: RallyState, aimHeadingDeg: number, aimPitchDeg: number, elevated: boolean) => void
}

function railMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0x3a3126,
    emissive: 0xf0d2a8,
    emissiveIntensity: 0.85,
    roughness: 0.45,
    metalness: 0.08,
    fog: false,
  })
}

function addBox(
  parent: THREE.Object3D,
  size: [number, number, number],
  position: [number, number, number],
  material: THREE.Material,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material)
  mesh.position.set(...position)
  parent.add(mesh)
  return mesh
}

function glowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not draw the fireball glow')
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.45)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 128, 128)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function buildCourt(scene: THREE.Scene, shield: THREE.Group): { ripple: THREE.Mesh; discRadius: number } {
  const { halfWidth, nearZ, farZ, ballAltitude } = COURT
  const length = nearZ - farZ
  const width = halfWidth * 2
  const midZ = (nearZ + farZ) / 2
  const rail = railMaterial()
  const seam = new THREE.MeshBasicMaterial({
    color: 0xcbb892,
    transparent: true,
    opacity: 0.34,
    fog: false,
  })
  const line = new THREE.MeshBasicMaterial({
    color: 0xffe6bf,
    transparent: true,
    opacity: 0.9,
    fog: false,
    toneMapped: false,
  })

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(width, length),
    new THREE.MeshStandardMaterial({
      color: 0x1a1e28,
      roughness: 0.92,
      metalness: 0,
      fog: false,
    }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0, 0.04, midZ)
  scene.add(floor)

  for (let z = farZ + 8; z < nearZ - 1; z += 8) {
    addBox(scene, [width - 0.4, 0.02, 0.035], [0, 0.055, z], seam)
  }

  const yRail = 0.22
  addBox(scene, [width, 0.1, 0.08], [0, yRail, farZ], rail)
  addBox(scene, [width, 0.1, 0.08], [0, yRail, nearZ], rail)
  addBox(scene, [0.08, 0.1, length], [-halfWidth, yRail, midZ], rail)
  addBox(scene, [0.08, 0.1, length], [halfWidth, yRail, midZ], rail)

  addBox(scene, [width, 0.02, 0.03], [0, ballAltitude, farZ], line)
  addBox(scene, [width, 0.02, 0.03], [0, ballAltitude, nearZ], line)
  addBox(scene, [0.03, 0.02, length], [-halfWidth, ballAltitude, midZ], line)
  addBox(scene, [0.03, 0.02, length], [halfWidth, ballAltitude, midZ], line)

  const post = railMaterial()
  post.emissiveIntensity = 0.9
  for (const x of [-halfWidth, halfWidth]) {
    for (const z of [farZ, nearZ]) {
      addBox(scene, [0.16, 2.05, 0.16], [x, 1.02, z], post)
    }
  }

  const shieldMaterial = new THREE.MeshBasicMaterial({
    color: 0xb7d9f5,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  })
  const rimSteps = 48
  const radial = (COURT.shieldWidthDeg / 2) * (Math.PI / 180)
  const radius = FORTRESS.shield
  const discRadius = Math.sin(radial) * radius
  const discZ = Math.cos(radial) * radius
  const rim: number[] = []
  for (let step = 0; step < rimSteps; step += 1) {
    const a0 = (step / rimSteps) * Math.PI * 2
    const a1 = ((step + 1) / rimSteps) * Math.PI * 2
    const point = (angle: number, grow: number) => ({
      x: Math.cos(angle) * discRadius * grow,
      y: Math.sin(angle) * discRadius * grow,
      z: discZ,
    })
    const a = point(a0, 1)
    const b = point(a1, 1)
    const c = point(a0, 0.988)
    const d = point(a1, 0.988)
    rim.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z, a.x, a.y, a.z, d.x, d.y, d.z, c.x, c.y, c.z)
  }
  const rimGeometry = new THREE.BufferGeometry()
  rimGeometry.setAttribute('position', new THREE.Float32BufferAttribute(rim, 3))
  shield.add(new THREE.Mesh(rimGeometry, shieldMaterial))
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(discRadius * 0.988, 48),
    new THREE.MeshBasicMaterial({
      color: 0xc5dff6,
      transparent: true,
      opacity: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
    }),
  )
  lens.position.z = discZ
  const ripple = new THREE.Mesh(
    new THREE.RingGeometry(0.94, 1, 64),
    new THREE.MeshBasicMaterial({
      color: 0xd7ecff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
    }),
  )
  ripple.position.z = discZ
  ripple.visible = false
  shield.add(lens, ripple)
  scene.add(shield)
  return { ripple, discRadius }
}

export function createCourtView(scene: THREE.Scene): CourtView {
  const shield = new THREE.Group()
  const { ripple, discRadius } = buildCourt(scene, shield)
  const shieldReads = new Map<string, 'catch' | 'block'>()
  const texture = glowTexture()
  const target = new THREE.Mesh(
    new THREE.PlaneGeometry(COURT.targetHalfWidth * 2, 1.5),
    new THREE.MeshBasicMaterial({
      color: 0xffb15a,
      transparent: true,
      opacity: 0.05,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    }),
  )
  target.position.set(0, COURT.ballAltitude, COURT.farZ + 0.04)
  scene.add(target)

  const flashes: THREE.Mesh[] = []
  const flashMaterial = () =>
    new THREE.MeshBasicMaterial({
      color: 0xfff6e4,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    })
  for (let i = 0; i < 8; i += 1) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), flashMaterial())
    mesh.visible = false
    scene.add(mesh)
    flashes.push(mesh)
  }

  const balls = new Map<string, THREE.Group>()
  const trails = new Map<string, THREE.Mesh>()
  const trailMaterial = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  })
  const held = new THREE.Group()
  const heldCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 18, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false, toneMapped: false }),
  )
  const heldHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      color: 0xfff1cc,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    }),
  )
  heldHalo.scale.set(1.7, 1.7, 1)
  const heldHot = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      color: 0xfff8ee,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    }),
  )
  heldHot.scale.set(0.5, 0.5, 1)
  heldHot.renderOrder = 2
  held.add(heldCore, heldHalo, heldHot)
  held.visible = false
  scene.add(held)

  function ballGroup(color: number): THREE.Group {
    const group = new THREE.Group()
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(COURT.ballRadius, 18, 12),
      new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false }),
    )
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: texture,
        color,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    )
    halo.scale.set(0.95, 0.95, 1)
    const hot = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: texture,
        color: 0xfff8ee,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    )
    hot.scale.set(0.42, 0.42, 1)
    hot.renderOrder = 2
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(1.15, 24),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
        toneMapped: false,
      }),
    )
    pool.rotation.x = -Math.PI / 2
    pool.position.y = 0.05 - COURT.ballAltitude
    pool.name = 'pool'
    const light = new THREE.PointLight(color, 3.5, 4.5, 2)
    group.add(core, halo, hot, pool, light)
    return group
  }

  function placeFlash(mesh: THREE.Mesh, flash: RallyState['flashes'][number]): void {
    const y = flash.y
    if (flash.surface === 'left') {
      mesh.position.set(-COURT.halfWidth + 0.05, y, flash.z)
      mesh.rotation.set(0, Math.PI / 2, 0)
    } else if (flash.surface === 'right') {
      mesh.position.set(COURT.halfWidth - 0.05, y, flash.z)
      mesh.rotation.set(0, -Math.PI / 2, 0)
    } else if (flash.surface === 'near') {
      mesh.position.set(flash.x, y, COURT.nearZ - 0.05)
      mesh.rotation.set(0, Math.PI, 0)
    } else if (flash.surface === 'far') {
      mesh.position.set(flash.x, y, COURT.farZ + 0.05)
      mesh.rotation.set(0, 0, 0)
    } else if (flash.surface === 'floor') {
      mesh.position.set(flash.x, COURT.ballRadius, flash.z)
      mesh.rotation.set(-Math.PI / 2, 0, 0)
    } else if (flash.surface === 'ceiling') {
      mesh.position.set(flash.x, FORTRESS.ceiling - 0.04, flash.z)
      mesh.rotation.set(Math.PI / 2, 0, 0)
    } else {
      mesh.position.set(flash.x, y, flash.z)
      mesh.lookAt(0, y, 0)
    }
    const material = mesh.material
    if (material instanceof THREE.MeshBasicMaterial) {
      material.opacity = Math.max(0, 1 - flash.age / 0.38)
    }
    mesh.visible = true
  }

  function writeTrail(trail: THREE.Mesh, fireball: RallyState['balls'][number]): void {
    const life = 0.26
    const samples = fireball.trail.filter((point) => point.age <= life)
    if (samples.length < 2) {
      trail.visible = false
      return
    }
    const positions: number[] = []
    const colors: number[] = []
    const red = ((fireball.color >> 16) & 255) / 255
    const green = ((fireball.color >> 8) & 255) / 255
    const blue = (fireball.color & 255) / 255
    const side = new THREE.Vector3()
    const direction = new THREE.Vector3()
    const up = new THREE.Vector3()
    const along = (age: number) => {
      const head = Math.max(0, 1 - age / life)
      return Math.min(1, head / 0.28)
    }
    const widthAt = (age: number) => 0.075 * along(age)
    const tintAt = (age: number) => {
      const body = along(age)
      const hot = body * 0.75
      return {
        r: red * body + hot * (1 - red),
        g: green * body + hot * (1 - green),
        b: blue * body + hot * (1 - blue),
      }
    }
    for (let index = 0; index < samples.length - 1; index += 1) {
      const a = samples[index]!
      const b = samples[index + 1]!
      direction.set(b.x - a.x, b.y - a.y, b.z - a.z)
      if (direction.lengthSq() < 1e-8) continue
      direction.normalize()
      up.set(Math.abs(direction.y) > 0.92 ? 1 : 0, Math.abs(direction.y) > 0.92 ? 0 : 1, 0)
      side.crossVectors(direction, up).normalize()
      const widthA = widthAt(a.age)
      const widthB = widthAt(b.age)
      const ax = side.x * widthA
      const ay = side.y * widthA
      const az = side.z * widthA
      const bx = side.x * widthB
      const by = side.y * widthB
      const bz = side.z * widthB
      positions.push(
        a.x - ax, a.y - ay, a.z - az,
        a.x + ax, a.y + ay, a.z + az,
        b.x + bx, b.y + by, b.z + bz,
        a.x - ax, a.y - ay, a.z - az,
        b.x + bx, b.y + by, b.z + bz,
        b.x - bx, b.y - by, b.z - bz,
      )
      const colorA = tintAt(a.age)
      const colorB = tintAt(b.age)
      colors.push(
        colorA.r, colorA.g, colorA.b, colorA.r, colorA.g, colorA.b, colorB.r, colorB.g, colorB.b,
        colorA.r, colorA.g, colorA.b, colorB.r, colorB.g, colorB.b, colorB.r, colorB.g, colorB.b,
      )
    }
    if (positions.length === 0) {
      trail.visible = false
      return
    }
    trail.geometry.dispose()
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    trail.geometry = geometry
    trail.visible = true
  }

  return {
    update(rally, aimHeadingDeg, aimPitchDeg, elevated) {
      const aim = defenseDirection(aimHeadingDeg, aimPitchDeg, elevated)
      shield.lookAt(aim.x, aim.y, aim.z)
      const targetMaterial = target.material
      if (targetMaterial instanceof THREE.MeshBasicMaterial) {
        targetMaterial.opacity = 0.05 + rally.targetGlow * 0.12
      }

      const live = new Set(rally.balls.map((item) => item.id))
      for (const [id, group] of balls) {
        if (live.has(id)) continue
        scene.remove(group)
        balls.delete(id)
        const trail = trails.get(id)
        if (trail) {
          trail.geometry.dispose()
          scene.remove(trail)
          trails.delete(id)
        }
      }

      for (const fireball of rally.balls) {
        let group = balls.get(fireball.id)
        if (!group) {
          group = ballGroup(fireball.color)
          balls.set(fireball.id, group)
          scene.add(group)
          const trail = new THREE.Mesh(new THREE.BufferGeometry(), trailMaterial)
          trails.set(fireball.id, trail)
          scene.add(trail)
        }
        group.position.set(fireball.x, fireball.y, fireball.z)
        const hot = group.children[2]
        if (hot instanceof THREE.Sprite) {
          const reach = Math.hypot(fireball.x, fireball.y, fireball.z) || 1
          const lift = COURT.ballRadius * 1.08
          hot.position.set((-fireball.x / reach) * lift, (-fireball.y / reach) * lift, (-fireball.z / reach) * lift)
        }
        const trail = trails.get(fireball.id)
        if (trail) writeTrail(trail, fireball)
      }

      const seenShields = new Set<string>()
      let blockRipple: { age: number } | null = null
      for (const flash of rally.flashes) {
        if (flash.surface !== 'shield') continue
        const key = `${flash.x.toFixed(2)}|${flash.y.toFixed(2)}|${flash.z.toFixed(2)}`
        seenShields.add(key)
        if (!shieldReads.has(key)) shieldReads.set(key, rally.held ? 'catch' : 'block')
        if (shieldReads.get(key) === 'block' && (!blockRipple || flash.age < blockRipple.age)) {
          blockRipple = { age: flash.age }
        }
      }
      for (const key of shieldReads.keys()) {
        if (!seenShields.has(key)) shieldReads.delete(key)
      }
      const rippleMaterial = ripple.material
      if (blockRipple && rippleMaterial instanceof THREE.MeshBasicMaterial) {
        const along = Math.min(1, blockRipple.age / 0.22)
        ripple.visible = along < 1
        ripple.scale.set(discRadius * Math.max(0.08, along), discRadius * Math.max(0.08, along), 1)
        rippleMaterial.opacity = (1 - along) * (1 - along) * 0.7
      } else {
        ripple.visible = false
      }

      held.visible = rally.held !== null
      if (rally.held) {
        const distance = FORTRESS.shield + FORTRESS.orbClearance
        const heldFor = heldSeconds(rally)
        const ratio = chargeRatio(heldFor)
        const parity = Math.exp(-((ratio - 1) ** 2) * 28)
        const grown = (0.55 + ratio * 0.45) * (1 + Math.sin(rally.elapsed * 9) * (0.03 + parity * 0.2))
        const compress = heldFor < 0.14 ? 0.28 + (heldFor / 0.14) * (grown - 0.28) : grown
        held.position.set(aim.x * distance, aim.y * distance, aim.z * distance)
        held.scale.setScalar(compress)
        const heldMark = held.children[2]
        if (heldMark instanceof THREE.Sprite) {
          heldMark.position.set(-aim.x * 0.24, -aim.y * 0.24, -aim.z * 0.24)
        }
        const halo = held.children[1]
        if (halo instanceof THREE.Sprite) {
          halo.material.color.setHex(rally.held.color)
          halo.material.opacity = 0.35 + Math.min(1, ratio / 2) * 0.55
        }
        const core = held.children[0]
        if (core instanceof THREE.Mesh && core.material instanceof THREE.MeshBasicMaterial) {
          core.material.color.setHex(rally.held.color)
        }
      }

      flashes.forEach((mesh) => {
        mesh.visible = false
      })
      rally.flashes.slice(0, flashes.length).forEach((flash, index) => {
        const mesh = flashes[index]
        if (mesh) placeFlash(mesh, flash)
      })
    },
  }
}

export function paintEdge(element: HTMLElement, cue: EdgeCue | undefined): void {
  if (!cue) {
    element.style.opacity = '0'
    return
  }
  const strength = cueStrength(cue)
  const red = (cue.color >> 16) & 255
  const green = (cue.color >> 8) & 255
  const blue = cue.color & 255
  element.style.setProperty('--glow', `rgba(${red}, ${green}, ${blue}, 0.92)`)
  element.style.opacity = String(0.12 + strength * 0.78)
  const thick = `${10 + strength * 24}%`
  if (cue.side === 'left' || cue.side === 'right') {
    element.style.width = thick
    element.style.height = '100%'
  } else if (cue.side === 'top' || cue.side === 'bottom') {
    element.style.width = '100%'
    element.style.height = thick
  } else {
    element.style.width = thick
    element.style.height = thick
  }
}
