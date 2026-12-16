import * as THREE from 'three'
import type { Quat } from '../quat'
import { cameraQuaternion, quatMultiply } from '../quat'
import { SEATS, type FourCorners } from '../sim/fourCorners'
import { EYE_HEIGHT, HORIZONTAL_FOV_DEG, MAX_PIXEL_RATIO } from '../tuning'
import { visualAim } from './irisMotion'
import { createFourCornersView } from './fourCornersView'
import { verticalFovDegrees } from './fov'

export type View = {
  render: (
    headingDeg: number,
    pitchDeg: number,
    orientation: Quat | null,
    match: FourCorners,
    finalFade?: number,
  ) => void
  resize: () => void
}

export type Feedback = 'catch' | 'charged' | 'impact' | 'unstable'

export function createView(stage: HTMLElement, effects = {
  light: 1, instability: 0, shake: 0,
  feedback: undefined as ((event: Feedback) => void) | undefined,
}): View {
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
  let lastImpact: FourCorners['impact'] = null
  let lastGrip: number | undefined
  let charged = false
  let unstable = false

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
    render(headingDeg, pitchDeg, orientation, match, finalFade = 0) {
      const aim = orientation ?? cameraQuaternion(headingDeg, pitchDeg)
      const seat = SEATS[0]!
      const rotated = quatMultiply(cameraQuaternion(seat.heading, 0), aim)
      camera.position.set(seat.center.x, EYE_HEIGHT, seat.center.z)
      camera.quaternion.set(rotated.x, rotated.y, rotated.z, rotated.w)
      // Apply future eclipse and overcharge effects after the calibrated pose.
      const time = match.elapsed
      if (effects.shake) {
        camera.rotateX(effects.shake * .008 * Math.sin(time * 42))
        camera.rotateY(effects.shake * .01 * Math.sin(time * 35))
      }
      const brightness = effects.light === 1 ? '' : `brightness(${effects.light})`
      if (canvas.style.filter !== brightness) canvas.style.filter = brightness
      const grip = match.corners[0].held?.since
      if (grip !== lastGrip && grip !== undefined) effects.feedback?.('catch')
      else if (match.impact && match.impact !== lastImpact) effects.feedback?.('impact')
      const full = grip !== undefined && time - grip >= 2
      if (full && !charged) effects.feedback?.('charged')
      if (effects.instability > 0 && !unstable) effects.feedback?.('unstable')
      unstable = effects.instability > 0
      charged = full
      lastGrip = grip
      lastImpact = match.impact
      matchView.update(match, camera, effects, visualAim(match, headingDeg, pitchDeg), finalFade)
      renderer.render(matchView.scene, camera)
    },
  }
}
