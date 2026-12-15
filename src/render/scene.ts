import * as THREE from 'three'
import type { Quat } from '../quat'
import { cameraQuaternion, quatMultiply } from '../quat'
import { SEATS, type FourCorners } from '../sim/fourCorners'
import { createFourCornersView } from './fourCornersView'
import type { RallyState } from '../sim/rally'
import { EYE_HEIGHT, HORIZONTAL_FOV_DEG, MAX_PIXEL_RATIO } from '../tuning'
import { createCourtView } from './courtView'
import { createFortressView } from './fortressView'
import { verticalFovDegrees } from './fov'

export type View = {
  render: (
    rally: RallyState,
    headingDeg: number,
    pitchDeg: number,
    orientation: Quat | null,
    elevated: boolean,
    match: FourCorners | null,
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

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x05060a)
  const camera = new THREE.PerspectiveCamera(60, 1, 0.08, 800)
  camera.position.set(0, EYE_HEIGHT, 0)
  scene.add(new THREE.HemisphereLight(0x243044, 0x070604, 0.55))
  const court = createCourtView(scene)
  const fortress = createFortressView(scene)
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
    render(rally, headingDeg, pitchDeg, orientation, elevated, match) {
      const aim = orientation ?? cameraQuaternion(headingDeg, pitchDeg)
      if (match) {
        const seat = SEATS[0]!
        const rotated = quatMultiply(cameraQuaternion(seat.heading, 0), aim)
        camera.position.set(seat.center.x, EYE_HEIGHT, seat.center.z)
        camera.quaternion.set(rotated.x, rotated.y, rotated.z, rotated.w)
        matchView.update(match)
        renderer.render(matchView.scene, camera)
        return
      }
      camera.position.set(0, EYE_HEIGHT, 0)
      camera.quaternion.set(aim.x, aim.y, aim.z, aim.w)
      court.update(rally, headingDeg, pitchDeg, elevated)
      fortress.update(rally, headingDeg, pitchDeg, elevated)
      renderer.render(scene, camera)
    },
  }
}
