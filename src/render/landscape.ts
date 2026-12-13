import * as THREE from 'three'
import { bodyPosition } from '../angles'
import type { WorldState } from '../sim/world'

export type Landscape = {
  firmament: THREE.Object3D
  update: (world: WorldState) => void
}

type Crystal = {
  mesh: THREE.Object3D
  baseY: number
  phase: number
}

function mulberry32(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function glowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not draw the glow')
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.18, 'rgba(255,255,255,0.55)')
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.16)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 128, 128)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function glowSprite(texture: THREE.Texture, color: number, scale: number, opacity: number): THREE.Sprite {
  const material = new THREE.SpriteMaterial({
    map: texture,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  })
  const sprite = new THREE.Sprite(material)
  sprite.scale.set(scale, scale, 1)
  return sprite
}

function stoneMaterial(color: number, emissive: number, intensity: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: intensity,
    roughness: 0.72,
    metalness: 0.06,
  })
}

function createSky(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    fog: false,
    toneMapped: false,
    depthWrite: false,
    depthTest: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vDir = world.xyz - cameraPosition;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        float y = dir.y;
        vec3 zenith = vec3(0.008, 0.011, 0.026);
        vec3 mid = vec3(0.02, 0.026, 0.048);
        vec3 horizon = vec3(0.055, 0.042, 0.048);
        float above = smoothstep(0.0, 0.5, y);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.16, y));
        col = mix(col, zenith, above);
        float band = exp(-1400.0 * y * y);
        col += vec3(0.62, 0.32, 0.14) * band * 0.85;
        float air = exp(-18.0 * (y - 0.34) * (y - 0.34));
        col += vec3(0.02, 0.03, 0.06) * air;
        if (y < 0.0) {
          col = mix(vec3(0.012, 0.011, 0.016), horizon, smoothstep(-0.25, 0.0, y));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 48, 32), material)
  sky.frustumCulled = false
  sky.renderOrder = -2
  return sky
}

function createStars(rand: () => number): THREE.Points {
  const count = 880
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const color = new THREE.Color()
  let written = 0
  while (written < count) {
    const z = rand() * 2 - 1
    const theta = rand() * Math.PI * 2
    const radial = Math.sqrt(Math.max(0, 1 - z * z))
    const dirY = z
    if (dirY < 0.04 && rand() > 0.12) continue
    const radius = 210
    positions[written * 3] = radial * Math.cos(theta) * radius
    positions[written * 3 + 1] = dirY * radius
    positions[written * 3 + 2] = radial * Math.sin(theta) * radius
    const warm = rand() > 0.92
    const brightness = 0.55 + rand() * 0.45
    color.set(warm ? 0xf0c59a : 0xd5def2)
    colors[written * 3] = color.r * brightness
    colors[written * 3 + 1] = color.g * brightness
    colors[written * 3 + 2] = color.b * brightness
    written += 1
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const stars = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 1.35,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      fog: false,
    }),
  )
  stars.frustumCulled = false
  stars.renderOrder = -1
  return stars
}

function createGround(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    toneMapped: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec3 vWorld;
      void main() {
        float dist = length(vWorld.xz);
        float fade = smoothstep(4.0, 260.0, dist);
        vec3 near = vec3(0.012, 0.013, 0.02);
        vec3 far = vec3(0.05, 0.038, 0.042);
        vec3 col = mix(near, far, fade);
        float path = exp(-pow(vWorld.x * 0.055, 2.0));
        float along = smoothstep(8.0, 36.0, -vWorld.z) * (1.0 - smoothstep(70.0, 190.0, -vWorld.z));
        col += vec3(0.42, 0.18, 0.06) * path * along * 0.28;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  const ground = new THREE.Mesh(new THREE.CircleGeometry(700, 96), material)
  ground.rotation.x = -Math.PI / 2
  return ground
}

function createSpire(glow: THREE.Texture): THREE.Group {
  const group = new THREE.Group()
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 1.7, 18, 6),
    stoneMaterial(0x242a38, 0xb7c9e8, 0.55),
  )
  shaft.position.y = 9
  const needle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.42, 8, 6),
    stoneMaterial(0xd7e7ff, 0xf4f7ff, 1.4),
  )
  needle.position.y = 22
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.28, 36, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xd7e7ff,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  )
  column.position.y = 16
  const lamp = glowSprite(glow, 0xe7f0ff, 7.5, 0.8)
  lamp.position.y = 26.2
  const light = new THREE.PointLight(0xd7e7ff, 70, 48, 2)
  light.position.y = 24
  group.add(shaft, needle, column, lamp, light)
  return group
}

function createGate(glow: THREE.Texture): THREE.Group {
  const group = new THREE.Group()
  const pierMaterial = stoneMaterial(0x16110d, 0xff9a3c, 0.06)
  const left = new THREE.Mesh(new THREE.BoxGeometry(1.35, 14, 1.7), pierMaterial)
  left.position.set(-4.1, 7, 0)
  const right = new THREE.Mesh(new THREE.BoxGeometry(1.35, 14, 1.7), pierMaterial)
  right.position.set(4.1, 7, 0)
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(10, 1.35, 1.9), pierMaterial)
  lintel.position.y = 14.6
  const portal = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 12.4),
    new THREE.MeshBasicMaterial({
      color: 0xff9a3c,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  )
  portal.position.set(0, 6.4, 0)
  const lamp = glowSprite(glow, 0xffb15a, 12, 0.75)
  lamp.position.set(0, 6.5, 0.2)
  const light = new THREE.PointLight(0xff9a3c, 120, 55, 2)
  light.position.set(0, 6.6, 0.4)
  group.add(left, right, lintel, portal, lamp, light)
  return group
}

function createWell(glow: THREE.Texture): { group: THREE.Group; crystals: Crystal[] } {
  const group = new THREE.Group()
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(4.2, 40),
    new THREE.MeshStandardMaterial({
      color: 0x100818,
      emissive: 0x3a2468,
      emissiveIntensity: 0.45,
      roughness: 0.4,
      metalness: 0.1,
    }),
  )
  disc.rotation.x = -Math.PI / 2
  disc.position.y = 0.05
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(4.15, 0.16, 8, 48),
    stoneMaterial(0x241838, 0xb9a0ff, 0.7),
  )
  rim.rotation.x = Math.PI / 2
  rim.position.y = 0.2
  group.add(disc, rim)
  const crystalMaterial = stoneMaterial(0x1a1028, 0xc7b0ff, 1.15)
  const crystals: Crystal[] = []
  const count = 9
  for (let i = 0; i < count; i += 1) {
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), crystalMaterial)
    const angle = (i / count) * Math.PI * 2
    const baseY = 1.7 + (i % 3) * 0.35
    mesh.position.set(Math.cos(angle) * 3.4, baseY, Math.sin(angle) * 3.4)
    mesh.scale.set(0.7, 2.8, 0.7)
    mesh.rotation.y = angle
    group.add(mesh)
    crystals.push({ mesh, baseY, phase: i * 0.7 })
  }
  const lamp = glowSprite(glow, 0xb9a0ff, 11, 0.62)
  lamp.position.y = 2.2
  const light = new THREE.PointLight(0x9b7cff, 70, 40, 2)
  light.position.y = 1.6
  group.add(lamp, light)
  return { group, crystals }
}

function createWanderer(glow: THREE.Texture): {
  group: THREE.Group
  halo: THREE.Sprite
} {
  const group = new THREE.Group()
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.85, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false }),
  )
  const halo = glowSprite(glow, 0xf4e2a8, 14, 0.9)
  const outer = glowSprite(glow, 0xf4e2a8, 26, 0.35)
  const light = new THREE.PointLight(0xf4e2a8, 140, 70, 2)
  group.add(core, halo, outer, light)
  return { group, halo }
}

export function createLandscape(scene: THREE.Scene): Landscape {
  const rand = mulberry32(0xec40)
  const glow = glowTexture()
  const firmament = new THREE.Group()
  firmament.add(createSky(), createStars(rand))
  const spire = createSpire(glow)
  const gate = createGate(glow)
  const well = createWell(glow)
  const wanderer = createWanderer(glow)
  const anchors = new Map<string, THREE.Object3D>([
    ['spire', spire],
    ['gate', gate],
    ['well', well.group],
    ['wanderer', wanderer.group],
  ])
  scene.add(firmament, createGround(), spire, gate, well.group, wanderer.group)
  scene.add(new THREE.HemisphereLight(0x243044, 0x070604, 0.28))
  scene.fog = new THREE.FogExp2(0x161018, 0.012)

  return {
    firmament,
    update(world) {
      const breathe = 0.72 + Math.sin(performance.now() * 0.0011) * 0.12
      const lamp = spire.children.find((child) => child instanceof THREE.Sprite)
      if (lamp instanceof THREE.Sprite) lamp.material.opacity = breathe
      for (const body of world.bodies) {
        const anchor = anchors.get(body.id)
        if (!anchor) continue
        const place = bodyPosition(body.headingDeg, body.distance, body.altitude)
        anchor.position.set(place.x, place.y, place.z)
        if (body.id === 'gate') anchor.lookAt(0, place.y, 0)
      }
      for (const crystal of well.crystals) {
        crystal.mesh.position.y = crystal.baseY + Math.sin(world.elapsed * 0.6 + crystal.phase) * 0.12
      }
      wanderer.halo.material.opacity = 0.7 + Math.sin(world.elapsed * 1.4) * 0.12
    },
  }
}
