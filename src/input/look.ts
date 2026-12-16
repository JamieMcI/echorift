import { MAX_BALLS, ORIENTATION_SILENCE_MS } from '../tuning'
import { createAim, dragAim, lookPitch, recenterAim, type AimState } from './aim'
import { deviceQuaternion, poseFromDevice } from './orientation'
import type { Quat } from '../quat'

type Sample = { alpha: number; beta: number; gamma: number }

type OrientationEventCtor = {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

export type LookController = {
  readonly aim: AimState
  start: () => void
  clearPointer: () => void
  recenter: () => void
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
    ? `Move the mouse to look. Hold Space to catch. + adds orbs up to ${MAX_BALLS}. V toggles height. X starts another round. Esc releases the cursor.`
    : `Drag to turn. Hold the pad to catch. + adds orbs up to ${MAX_BALLS}. Height and Reset stay off the glass.`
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
    const pitch = lookPitch(pose.pitchDeg,aim.pitchLimitDeg)
    aim.rawHeadingDeg = pose.rawHeadingDeg
    aim.headingDeg = pose.headingDeg
    aim.pitchDeg = pitch
  }

  // Capture the raw sensor pose, including tilt beyond the current camera stops.
  function calibrate(sample: Sample): void {
    neutral = deviceQuaternion(sample.alpha, sample.beta, sample.gamma, screenAngleDegrees())
    aim.yawOffsetDeg = 0
    applySample(sample)
  }

  function onOrientation(event: DeviceOrientationEvent): void {
    if (event.alpha == null || event.beta == null || event.gamma == null) return
    lastSample = { alpha: event.alpha, beta: event.beta, gamma: event.gamma }
    if (!neutral) {
      calibrate(lastSample)
      usingOrientation = true
      window.clearTimeout(silenceTimer)
      if (document.pointerLockElement === options.stage) document.exitPointerLock()
      hideHint()
      return
    }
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
      if (usingOrientation && lastSample) calibrate(lastSample)
      else recenterAim(aim)
    },
    usesOrientation() {
      return usingOrientation
    },
  }
}
