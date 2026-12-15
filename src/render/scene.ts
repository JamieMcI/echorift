import * as THREE from 'three'
import type { Quat } from '../quat'
import { cameraQuaternion, quatMultiply } from '../quat'
import { SEATS, type FourCorners } from '../sim/fourCorners'
import { EYE_HEIGHT, HORIZONTAL_FOV_DEG, MAX_PIXEL_RATIO } from '../tuning'
import { createFourCornersView } from './fourCornersView'
import { verticalFovDegrees } from './fov'

export type View = {
  render: (
    headingDeg: number,
    pitchDeg: number,
    orientation: Quat | null,
    match: FourCorners,
  ) => void
  resize: () => void
}

export function createView(stage: HTMLElement): View {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  if (!renderer.getContext()) throw new Error('WebGL unavailable')
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.setClearColor(0x05060a)
  const canvas = renderer.domElement
  stage.prepend(canvas)

  const camera = new THREE.PerspectiveCamera(60, 1, 0.08, 800)
  const matchView = createFourCornersView()

  const resize = (): void => {
    const width = Math.max(stage.clientWidth, 1)
    const height = Math.max(stage.clientHeight, 1)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.fov = verticalFovDegrees(HORIZONTAL_FOV_DEG, camera.aspect)
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(stage)
  resize()

  return {
    resize,
    render(headingDeg, pitchDeg, orientation, match) {
      const aim = orientation ?? cameraQuaternion(headingDeg, pitchDeg)
      const seat = SEATS[0]!
      const rotated = quatMultiply(cameraQuaternion(seat.heading, 0), aim)
      camera.position.set(seat.center.x, EYE_HEIGHT, seat.center.z)
      camera.quaternion.set(rotated.x, rotated.y, rotated.z, rotated.w)
      matchView.update(match)
      renderer.render(matchView.scene, camera)
    },
  }
}
