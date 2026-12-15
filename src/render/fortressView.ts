import * as THREE from 'three'
import { farPlateCenters, nearTileCenters } from '../sim/dome'
import type { RallyState } from '../sim/rally'
import { COURT, FORTRESS } from '../tuning'

export type FortressView = {
  update: (rally: RallyState, elevated: boolean) => void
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

/** Keep a pane on the glass and above the floor when its center dips below it. */
function onShell(x: number, y: number, z: number, lift: number): THREE.Vector3 {
  const direction = new THREE.Vector3(x, y, z)
  if (direction.y < 0.4) {
    const horizontal = Math.hypot(direction.x, direction.z) || 1
    const raised = 0.55
    const reach = Math.sqrt(Math.max(FORTRESS.glass * FORTRESS.glass - raised * raised, 0.25))
    direction.set((direction.x / horizontal) * reach, raised, (direction.z / horizontal) * reach)
  }
  const length = direction.length() || 1
  return direction.multiplyScalar((FORTRESS.glass + lift) / length)
}

function hemisphere(radius: number, color: number, opacity: number): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(radius, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2)
  return new THREE.Mesh(geometry, glass(color, opacity))
}

export function createFortressView(scene: THREE.Scene): FortressView {
  const nearGlass = hemisphere(FORTRESS.glass, 0xc5d2ee, 0.14)
  const farGlass = hemisphere(FORTRESS.glass, 0xd4c6ea, 0.12)
  farGlass.position.set(0, 0, FORTRESS.farCenterZ)
  scene.add(nearGlass, farGlass)

  const nearTiles = new Map<string, THREE.Mesh>()
  for (const tile of nearTileCenters()) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 0.05), glass(0xe7eef8, 0.28))
    mesh.position.copy(onShell(tile.x, tile.y, tile.z, 0.05))
    mesh.lookAt(0, 0, 0)
    scene.add(mesh)
    nearTiles.set(tile.id, mesh)
  }

  const farCenter = new THREE.Vector3(0, 0, FORTRESS.farCenterZ)
  const farPlates = new Map<string, THREE.Mesh>()
  for (const plate of farPlateCenters()) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.85, 0.14), glass(0xe7d7b4, 0.9))
    const outward = new THREE.Vector3(plate.x, plate.y, plate.z).sub(farCenter).normalize()
    mesh.position.copy(farCenter).addScaledVector(outward, FORTRESS.glass + 0.08)
    mesh.lookAt(farCenter)
    scene.add(mesh)
    farPlates.set(plate.id, mesh)
  }

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 16, 12),
    glass(0xd9c8ff, 0.16),
  )
  core.position.set(0, COURT.ballAltitude, FORTRESS.farCenterZ)
  scene.add(core)

  const ceiling = new THREE.Group()
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(COURT.halfWidth * 2, COURT.nearZ - COURT.farZ),
    glass(0xd5e2f7, 0.07),
  )
  sheet.rotation.x = Math.PI / 2
  sheet.position.set(0, FORTRESS.ceiling, (COURT.nearZ + COURT.farZ) / 2)
  ceiling.add(sheet)
  const seam = glass(0xf4f7ff, 0.45)
  const spanZ = COURT.nearZ - COURT.farZ
  for (const x of [-COURT.halfWidth, 0, COURT.halfWidth]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, spanZ), seam)
    rib.position.set(x, FORTRESS.ceiling, (COURT.nearZ + COURT.farZ) / 2)
    ceiling.add(rib)
  }
  for (let z = COURT.farZ; z <= COURT.nearZ; z += 6) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(COURT.halfWidth * 2, 0.04, 0.04), seam)
    rib.position.set(0, FORTRESS.ceiling, z)
    ceiling.add(rib)
  }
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

  return {
    update(rally, elevated) {
      ceiling.visible = elevated
      for (const [id, mesh] of nearTiles) mesh.visible = !rally.brokenNear.includes(id)
      for (const [id, mesh] of farPlates) mesh.visible = !rally.brokenFar.includes(id)
      const material = core.material
      if (material instanceof THREE.MeshBasicMaterial) {
        material.opacity = 0.14 + Math.min(1, rally.farCoreGlow) * 0.7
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
