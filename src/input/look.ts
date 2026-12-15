import { ORIENTATION_SILENCE_MS } from '../tuning'
import { createAim, dragAim, recenterAim, type AimState } from './aim'
import { deviceQuaternion, poseFromDevice } from './orientation'
import { cameraQuaternion, type Quat } from '../quat'

type Sample = { alpha: number; beta: number; gamma: number }

type OrientationEventCtor = {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

export type LookController = {
  readonly aim: AimState
  start: () => void
  clearPointer: () => void
  recenter: () => void
  orientation: () => Quat | null
  usesOrientation: () => boolean
}

function screenAngleDegrees(): number {
  const angle = window.screen?.orientation?.angle
  if (typeof angle === 'number') return angle
  const legacy = (window as Window & { orientation?: number }).orientation
  return typeof legacy === 'number' ? legacy : 0
}

function requestOrientationPermission(): Promise<'granted' | 'denied'> | null {
  const ctor = window.DeviceOrientationEvent as unknown as OrientationEventCtor | undefined
  if (!ctor || typeof ctor.requestPermission !== 'function') return null
  try {
    return ctor.requestPermission()
  } catch {
    return Promise.reject(new Error('orientation permission'))
  }
}

function pointerHint(): string {
  const fine = window.matchMedia('(pointer: fine)').matches
  return fine
    ? 'Move the mouse to look. Hold Space to catch. + and − change the fireballs, up to six. V changes height. X resets the domes. Esc releases the cursor.'
    : 'Drag to turn. Hold the pad to catch. + and − change the fireballs. Height and Reset stay off the glass.'
}

export function createLook(options: {
  stage: HTMLElement
  onNeedPointer: (message: string) => void
  onHideHint: () => void
}): LookController {
  const aim = createAim()
  let started = false
  let usingOrientation = false
  let pointerUsed = false
  let dragging = false
  let pointerId: number | null = null
  let lastX = 0
  let lastY = 0
  let lockFailed = false
  let neutral: Quat | null = null
  let lastSample: Sample | null = null
  let orientationQuat: Quat | null = null
  let silenceTimer = 0
  let listening = false

  function hideHint(): void {
    options.onHideHint()
  }

  function applySample(sample: Sample): void {
    if (!neutral) return
    const pose = poseFromDevice(
      neutral,
      sample.alpha,
      sample.beta,
      sample.gamma,
      screenAngleDegrees(),
      aim.yawOffsetDeg,
    )
    const limit = aim.pitchLimitDeg
    const pitch = Math.min(limit, Math.max(-limit, pose.pitchDeg))
    aim.rawHeadingDeg = pose.rawHeadingDeg
    aim.headingDeg = pose.headingDeg
    aim.pitchDeg = pitch
    orientationQuat = cameraQuaternion(pose.headingDeg, pitch)
  }

  function onOrientation(event: DeviceOrientationEvent): void {
    if (event.alpha == null || event.beta == null || event.gamma == null) return
    if (!neutral) {
      neutral = deviceQuaternion(event.alpha, event.beta, event.gamma, screenAngleDegrees())
      usingOrientation = true
      aim.yawOffsetDeg = 0
      aim.rawHeadingDeg = 0
      aim.headingDeg = 0
      aim.pitchDeg = 0
      window.clearTimeout(silenceTimer)
      if (document.pointerLockElement === options.stage) document.exitPointerLock()
      hideHint()
    }
    lastSample = { alpha: event.alpha, beta: event.beta, gamma: event.gamma }
    applySample(lastSample)
  }

  function listenForOrientation(): void {
    if (listening) return
    listening = true
    window.addEventListener('deviceorientation', onOrientation)
    silenceTimer = window.setTimeout(() => {
      if (!usingOrientation && !pointerUsed) options.onNeedPointer(pointerHint())
    }, ORIENTATION_SILENCE_MS)
  }

  function endDrag(): void {
    dragging = false
    pointerId = null
  }

  function onPointerDown(event: PointerEvent): void {
    if (!started || usingOrientation) return
    const target = event.target
    if (target instanceof Element && target.closest('#controls, #hold')) return
    if (event.pointerType === 'mouse' && !lockFailed && document.pointerLockElement !== options.stage) {
      const request = options.stage.requestPointerLock()
      void Promise.resolve(request).catch(() => {
        lockFailed = true
      })
    }
    dragging = true
    pointerId = event.pointerId
    lastX = event.clientX
    lastY = event.clientY
    if (event.pointerType !== 'mouse' || lockFailed) {
      try {
        options.stage.setPointerCapture(event.pointerId)
      } catch {
        // The pointer can end before capture.
      }
    }
  }

  function onPointerMove(event: PointerEvent): void {
    if (!started || usingOrientation) return
    if (document.pointerLockElement === options.stage) {
      if (event.movementX === 0 && event.movementY === 0) return
      dragAim(aim, event.movementX, event.movementY)
      orientationQuat = null
      pointerUsed = true
      hideHint()
      return
    }
    if (!dragging || event.pointerId !== pointerId) return
    const dx = event.clientX - lastX
    const dy = event.clientY - lastY
    lastX = event.clientX
    lastY = event.clientY
    if (dx === 0 && dy === 0) return
    dragAim(aim, dx, dy)
    orientationQuat = null
    pointerUsed = true
    hideHint()
  }

  function armPointer(): void {
    options.stage.addEventListener('pointerdown', onPointerDown)
    options.stage.addEventListener('pointermove', onPointerMove)
    options.stage.addEventListener('pointerup', endDrag)
    options.stage.addEventListener('pointercancel', endDrag)
    options.stage.addEventListener('lostpointercapture', endDrag)
    options.stage.addEventListener('contextmenu', (event) => event.preventDefault())
    document.addEventListener('pointerlockerror', () => {
      lockFailed = true
    })
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === options.stage) endDrag()
    })
  }

  return {
    aim,
    start() {
      if (started) return
      const permission = requestOrientationPermission()
      started = true
      armPointer()
      const coarse = window.matchMedia('(pointer: coarse)').matches
      if (!coarse) {
        options.onNeedPointer(pointerHint())
        return
      }
      if (permission) {
        permission.then(
          (result) => {
            if (result === 'granted') listenForOrientation()
            else options.onNeedPointer(pointerHint())
          },
          () => options.onNeedPointer(pointerHint()),
        )
        return
      }
      if ('DeviceOrientationEvent' in window) {
        listenForOrientation()
        return
      }
      options.onNeedPointer(pointerHint())
    },
    clearPointer() {
      endDrag()
      if (document.pointerLockElement === options.stage) document.exitPointerLock()
    },
    recenter() {
      if (!started) return
      if (usingOrientation && neutral && lastSample) {
        recenterAim(aim, false)
        applySample(lastSample)
        return
      }
      recenterAim(aim, true)
      orientationQuat = null
    },
    orientation() {
      return usingOrientation ? orientationQuat : null
    },
    usesOrientation() {
      return usingOrientation
    },
  }
}
