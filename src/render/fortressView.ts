import * as THREE from 'three'
import { degToRad } from '../angles'
import { chargeRatio } from '../sim/charge'
import { defenseDirection, farPlateCenters, nearRowCenters, nearTileCenters, nearTileId } from '../sim/dome'
import { heldSeconds, type RallyState } from '../sim/rally'
import { COURT, FORTRESS } from '../tuning'

export type FortressView = {
  update: (rally: RallyState, aimHeadingDeg: number, aimPitchDeg: number, elevated: boolean) => void
}

const FLASH_LIFE = 0.38
const NEAR_COLUMNS = [-40, -20, 0, 20, 40] as const
const FAR_COLUMNS = [-1, 0, 1] as const
const FAR_ROWS = [-1, 0, 1] as const
const TILE_HALF = FORTRESS.tileDeg / 2

type SeamKind = 'solid' | 'faint' | 'none'

type Seam = {
  a: string | null
  b: string | null
  points: THREE.Vector3[]
}

function glass(color: number, opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  })
}

function onSphere(headingDeg: number, pitchDeg: number, radius: number): THREE.Vector3 {
  const pitch = degToRad(pitchDeg)
  const heading = degToRad(headingDeg)
  return new THREE.Vector3(
    Math.cos(pitch) * Math.sin(heading) * radius,
    Math.sin(pitch) * radius,
    -Math.cos(pitch) * Math.cos(heading) * radius,
  )
}

function arc(
  headingA: number,
  pitchA: number,
  headingB: number,
  pitchB: number,
  radius: number,
): THREE.Vector3[] {
  const steps = 6
  const points: THREE.Vector3[] = []
  for (let step = 0; step <= steps; step += 1) {
    const blend = step / steps
    const point = onSphere(
      headingA + (headingB - headingA) * blend,
      pitchA + (pitchB - pitchA) * blend,
      radius,
    )
    if (point.y >= 0.04) points.push(point)
  }
  return points
}

function seamKind(a: string | null, b: string | null, broken: ReadonlySet<string>): SeamKind {
  const goneA = a !== null && broken.has(a)
  const goneB = b !== null && broken.has(b)
  if (goneA && goneB) return 'none'
  if (goneA || goneB) return 'faint'
  return 'solid'
}

function nearSeams(): Seam[] {
  const rows = nearRowCenters()
  const radius = FORTRESS.glass + 0.03
  const seams: Seam[] = []
  const columnBounds = [
    NEAR_COLUMNS[0] - TILE_HALF,
    ...NEAR_COLUMNS.slice(0, -1).map((column, index) => (column + NEAR_COLUMNS[index + 1]!) / 2),
    NEAR_COLUMNS[NEAR_COLUMNS.length - 1]! + TILE_HALF,
  ]
  for (const row of rows) {
    for (let index = 0; index < columnBounds.length; index += 1) {
      const heading = columnBounds[index]!
      const left = index === 0 ? null : `near:${NEAR_COLUMNS[index - 1]}:${row}`
      const right = index === columnBounds.length - 1 ? null : `near:${NEAR_COLUMNS[index]}:${row}`
      seams.push({
        a: left,
        b: right,
        points: arc(heading, row - TILE_HALF, heading, row + TILE_HALF, radius),
      })
    }
  }
  const rowBounds = [
    rows[0]! - TILE_HALF,
    ...rows.slice(0, -1).map((row, index) => (row + rows[index + 1]!) / 2),
    rows[rows.length - 1]! + TILE_HALF,
  ]
  for (const column of NEAR_COLUMNS) {
    for (let index = 0; index < rowBounds.length; index += 1) {
      const pitch = rowBounds[index]!
      const below = index === 0 ? null : `near:${column}:${rows[index - 1]}`
      const above = index === rowBounds.length - 1 ? null : `near:${column}:${rows[index]}`
      seams.push({
        a: below,
        b: above,
        points: arc(column - TILE_HALF, pitch, column + TILE_HALF, pitch, radius),
      })
    }
  }
  return seams
}

function ring(center: THREE.Vector3, axis: THREE.Vector3, radius: number, segments = 72): THREE.Vector3[] {
  const up = Math.abs(axis.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
  const tangent = new THREE.Vector3().crossVectors(up, axis).normalize()
  const bitangent = new THREE.Vector3().crossVectors(axis, tangent).normalize()
  const points: THREE.Vector3[] = []
  for (let step = 0; step <= segments; step += 1) {
    const angle = (step / segments) * Math.PI * 2
    points.push(
      center
        .clone()
        .addScaledVector(tangent, Math.cos(angle) * radius)
        .addScaledVector(bitangent, Math.sin(angle) * radius),
    )
  }
  return points
}

function farFrames(): Seam[] {
  const plates = new Map(farPlateCenters().map((plate) => [plate.id, plate]))
  const dome = new THREE.Vector3(0, 0, FORTRESS.farCenterZ)
  const half = 0.86
  const seams: Seam[] = []

  const frame = (col: number, row: number) => {
    const plate = plates.get(`far:${col}:${row}`)
    if (!plate) return null
    const center = new THREE.Vector3(plate.x, plate.y, plate.z)
    const normal = center.clone().sub(dome).normalize()
    const reference = Math.abs(normal.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
    const tangent = new THREE.Vector3().crossVectors(reference, normal).normalize()
    const bitangent = new THREE.Vector3().crossVectors(normal, tangent).normalize()
    center.addScaledVector(normal, 0.06)
    return { center, tangent, bitangent }
  }

  const side = (
    col: number,
    row: number,
    along: 'tangent' | 'bitangent',
    sign: number,
  ): [THREE.Vector3, THREE.Vector3] | null => {
    const placed = frame(col, row)
    if (!placed) return null
    const span = along === 'tangent' ? placed.bitangent : placed.tangent
    const offset = along === 'tangent' ? placed.tangent : placed.bitangent
    const mid = placed.center.clone().addScaledVector(offset, sign * half)
    return [
      mid.clone().addScaledVector(span, half),
      mid.clone().addScaledVector(span, -half),
    ]
  }

  for (const row of FAR_ROWS) {
    for (let index = 0; index <= FAR_COLUMNS.length; index += 1) {
      const left = index === 0 ? null : `far:${FAR_COLUMNS[index - 1]}:${row}`
      const right = index === FAR_COLUMNS.length ? null : `far:${FAR_COLUMNS[index]}:${row}`
      const owner = left ?? right
      if (!owner) continue
      const [col, ownerRow] = owner.split(':').slice(1).map(Number) as [number, number]
      const edge = side(col, ownerRow, 'tangent', left ? 1 : -1)
      if (!edge) continue
      seams.push({ a: left, b: right, points: edge })
    }
  }
  for (const col of FAR_COLUMNS) {
    for (let index = 0; index <= FAR_ROWS.length; index += 1) {
      const below = index === 0 ? null : `far:${col}:${FAR_ROWS[index - 1]}`
      const above = index === FAR_ROWS.length ? null : `far:${col}:${FAR_ROWS[index]}`
      const owner = below ?? above
      if (!owner) continue
      const parts = owner.split(':').slice(1).map(Number)
      const edge = side(parts[0]!, parts[1]!, 'bitangent', below ? 1 : -1)
      if (!edge) continue
      seams.push({ a: below, b: above, points: edge })
    }
  }
  return seams
}

function pushRibbon(
  positions: number[],
  colors: number[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  color: THREE.Color,
  width: number,
): void {
  const direction = b.clone().sub(a)
  const length = direction.length()
  if (length < 1e-5) return
  direction.multiplyScalar(1 / length)
  const radial = a.clone().add(b).normalize()
  const side = new THREE.Vector3().crossVectors(direction, radial).normalize().multiplyScalar(width)
  const a0 = a.clone().sub(side)
  const a1 = a.clone().add(side)
  const b0 = b.clone().sub(side)
  const b1 = b.clone().add(side)
  positions.push(
    a0.x, a0.y, a0.z, b0.x, b0.y, b0.z, b1.x, b1.y, b1.z,
    a0.x, a0.y, a0.z, b1.x, b1.y, b1.z, a1.x, a1.y, a1.z,
  )
  for (let vertex = 0; vertex < 6; vertex += 1) colors.push(color.r, color.g, color.b)
}

function paintSeams(
  mesh: THREE.Mesh,
  seams: Seam[],
  broken: readonly string[],
  boosts: ReadonlyMap<string, number>,
  heldAt: THREE.Vector3 | null,
  ratio: number,
  elapsed: number,
  tint: THREE.Color,
  rest: number,
  width: number,
): void {
  const brokenSet = new Set(broken)
  const positions: number[] = []
  const colors: number[] = []
  const color = new THREE.Color()
  for (const seam of seams) {
    const kind = seamKind(seam.a, seam.b, brokenSet)
    if (kind === 'none' || seam.points.length < 2) continue
    const boost = Math.max(boosts.get(seam.a ?? '') ?? 0, boosts.get(seam.b ?? '') ?? 0)
    for (let index = 0; index < seam.points.length - 1; index += 1) {
      const point = seam.points[index]!
      let warmth = 0
      if (heldAt && ratio > 0) {
        const distance = point.distanceTo(heldAt)
        const near = Math.max(0, 1 - distance / 3.2)
        const parity = Math.exp(-((ratio - 1) ** 2) * 28)
        const unrest = ratio >= 1.9 ? 0.78 + Math.sin(elapsed * 2.6) * 0.22 : 1
        warmth = Math.min(1, near * Math.min(1, ratio / 2) * unrest * (1 + Math.sin(elapsed * 9) * parity * 0.35))
      }
      const level = (kind === 'solid' ? 0.5 : 0.28) * rest + boost * 0.9
      color.setRGB(
        tint.r * level + warmth * 0.95,
        tint.g * level + warmth * 0.55,
        tint.b * level + warmth * 0.22,
      )
      const span = width * (kind === 'solid' ? 1 : 0.8) * (1 + Math.min(1, boost + warmth) * 0.75)
      pushRibbon(positions, colors, point, seam.points[index + 1]!, color, span)
    }
  }
  mesh.geometry.dispose()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  mesh.geometry = geometry
  mesh.visible = positions.length > 0
}

function nearBoosts(rally: RallyState, centers: { id: string; x: number; y: number; z: number }[]): Map<string, number> {
  const boosts = boostsFor(rally, 'near-tile', centers)
  const shell = FORTRESS.glass + COURT.ballRadius
  for (const ball of rally.balls) {
    const closing = ball.x * ball.vx + ball.y * ball.vy + ball.z * ball.vz
    if (closing >= 0) continue
    const distance = Math.hypot(ball.x, ball.y, ball.z)
    if (distance < shell + 0.05 || distance > shell + 7) continue
    const id = nearTileId(ball.x, ball.y, ball.z)
    if (!id || rally.brokenNear.includes(id)) continue
    const strength = 1 - (distance - shell) / 7
    boosts.set(id, Math.max(boosts.get(id) ?? 0, strength))
  }
  return boosts
}

function boostsFor(rally: RallyState, surface: 'near-tile' | 'far-plate', centers: { id: string; x: number; y: number; z: number }[]): Map<string, number> {
  const boosts = new Map<string, number>()
  for (const flash of rally.flashes) {
    if (flash.surface !== surface) continue
    let best: { id: string; distance: number } | null = null
    for (const center of centers) {
      const distance = Math.hypot(center.x - flash.x, center.y - flash.y, center.z - flash.z)
      if (!best || distance < best.distance) best = { id: center.id, distance }
    }
    if (!best || best.distance > 2.2) continue
    const strength = Math.max(0, 1 - flash.age / FLASH_LIFE)
    boosts.set(best.id, Math.max(boosts.get(best.id) ?? 0, strength))
  }
  return boosts
}

function hemisphere(radius: number, color: number, opacity: number): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(radius, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2)
  return new THREE.Mesh(geometry, glass(color, opacity))
}

function ribbonMesh(color: number): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      color,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
    }),
  )
}

export function createFortressView(scene: THREE.Scene): FortressView {
  const nearGlass = hemisphere(FORTRESS.glass, 0xd5e2f4, 0.035)
  const farGlass = hemisphere(FORTRESS.glass, 0xf0d2a8, 0.055)
  farGlass.position.set(0, 0, FORTRESS.farCenterZ)
  scene.add(nearGlass, farGlass)

  const nearLattice = ribbonMesh(0xd7e4f6)
  const farLattice = ribbonMesh(0xf2d7a8)
  scene.add(nearLattice, farLattice)
  const nearEdges = nearSeams()
  const farEdges = farFrames()

  const nearRim = ribbonMesh(0xe7eef8)
  const nearEquator = ring(new THREE.Vector3(0, 0.08, 0), new THREE.Vector3(0, 1, 0), FORTRESS.glass)
  paintSeams(nearRim, [{ a: null, b: null, points: nearEquator }], [], new Map(), null, 0, 0, new THREE.Color(0xd5e4f8), 0.08, 0.006)

  const farCenter = new THREE.Vector3(0, 0, FORTRESS.farCenterZ)
  const crownLift = degToRad(24)
  const farCrown = ring(
    farCenter.clone().setY(Math.cos(crownLift) * FORTRESS.glass),
    new THREE.Vector3(0, 1, 0),
    Math.sin(crownLift) * FORTRESS.glass,
  )
  const farRim = ribbonMesh(0xf0c48a)
  paintSeams(farRim, [{ a: null, b: null, points: farCrown }], [], new Map(), null, 0, 0, new THREE.Color(0xf2c48a), 1, 0.045)
  scene.add(nearRim, farRim)

  const core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), glass(0xf0c9a0, 0.22))
  core.position.set(0, COURT.ballAltitude, FORTRESS.farCenterZ)
  scene.add(core)

  const ceiling = new THREE.Group()
  const rim = glass(0xf4f7ff, 0.55)
  const spanX = COURT.halfWidth * 2
  const spanZ = COURT.nearZ - COURT.farZ
  const midZ = (COURT.nearZ + COURT.farZ) / 2
  const y = FORTRESS.ceiling
  const edge = (size: [number, number, number], position: [number, number, number], material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material)
    mesh.position.set(...position)
    ceiling.add(mesh)
  }
  edge([spanX, 0.03, 0.03], [0, y, COURT.farZ], rim)
  edge([spanX, 0.03, 0.03], [0, y, COURT.nearZ], rim)
  edge([0.03, 0.03, spanZ], [-COURT.halfWidth, y, midZ], rim)
  edge([0.03, 0.03, spanZ], [COURT.halfWidth, y, midZ], rim)
  ceiling.visible = false
  scene.add(ceiling)

  const chips: THREE.Mesh[] = []
  const chipMaterial = glass(0xf6f1e4, 1)
  for (let index = 0; index < 24; index += 1) {
    const chip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.12), chipMaterial.clone())
    chip.visible = false
    scene.add(chip)
    chips.push(chip)
  }

  const nearCenters = nearTileCenters()
  const farCenters = farPlateCenters()

  return {
    update(rally, aimHeadingDeg, aimPitchDeg, elevated) {
      ceiling.visible = elevated
      const aim = defenseDirection(aimHeadingDeg, aimPitchDeg, elevated)
      const heldAt = rally.held
        ? new THREE.Vector3(aim.x, aim.y, aim.z).multiplyScalar(FORTRESS.shield + FORTRESS.orbClearance)
        : null
      const ratio = rally.held ? chargeRatio(heldSeconds(rally)) : 0
      paintSeams(
        nearLattice,
        nearEdges,
        rally.brokenNear,
        nearBoosts(rally, nearCenters),
        heldAt,
        ratio,
        rally.elapsed,
        new THREE.Color(0xd7e6f8),
        0.08,
        0.007,
      )
      paintSeams(
        farLattice,
        farEdges,
        rally.brokenFar,
        boostsFor(rally, 'far-plate', farCenters),
        heldAt,
        ratio,
        rally.elapsed,
        new THREE.Color(0xf3d0a0),
        1,
        0.055,
      )
      const material = core.material
      if (material instanceof THREE.MeshBasicMaterial) {
        material.opacity = 0.2 + Math.min(1, rally.farCoreGlow) * 0.65
      }
      const start = Math.max(0, rally.fragments.length - chips.length)
      chips.forEach((chip, index) => {
        const piece = rally.fragments[start + index]
        if (!piece) {
          chip.visible = false
          return
        }
        chip.visible = true
        chip.position.set(piece.x, piece.y, piece.z)
        const fade = chip.material
        if (fade instanceof THREE.MeshBasicMaterial) fade.opacity = Math.max(0, 1 - piece.age / 0.7)
      })
    },
  }
}
