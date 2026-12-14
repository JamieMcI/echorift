import { wrapDegrees } from './angles'
import { createCatchInput } from './input/catch'
import { createLook } from './input/look'
import { paintEdge } from './render/courtView'
import { createView } from './render/scene'
import { advanceClock, createClock, resetClock } from './sim/clock'
import { createRally, stepRally } from './sim/rally'
import { createWorld, stepWorld } from './sim/world'
import { FIXED_STEP_SECONDS } from './tuning'
import './style.css'

function required<T extends Element>(selector: string, kind: new () => T): T {
  const node = document.querySelector(selector)
  if (!(node instanceof kind)) throw new Error(`Missing ${selector}`)
  return node
}

const stage = required('#stage', HTMLElement)
const intro = required('#intro', HTMLElement)
const startButton = required('#start', HTMLButtonElement)
const hint = required('#hint', HTMLElement)
const lookHint = required('#look-hint', HTMLElement)
const heading = required('#heading', HTMLElement)
const recenterButton = required('#recenter', HTMLButtonElement)
const hold = required('#hold', HTMLButtonElement)
const edgeLeft = required('#edge-left', HTMLElement)
const edgeRight = required('#edge-right', HTMLElement)
const coarsePointer = window.matchMedia('(pointer: coarse)').matches

hint.textContent = window.matchMedia('(pointer: fine)').matches
  ? 'Click the view, then move the mouse. Hold Space to catch. R recenters.'
  : 'Turn the phone to look. Hold the glass to catch.'

const world = createWorld()
const rally = createRally()
const clock = createClock()
let started = false
let hidden = document.hidden
let lastNow = 0
let catchArmed = false
let gripValid = false
let releaseQueued = false

let view: ReturnType<typeof createView>
try {
  view = createView(stage)
} catch (error) {
  hint.textContent = error instanceof Error ? error.message : 'This window needs WebGL.'
  throw error
}

const look = createLook({
  stage,
  onNeedPointer(message) {
    lookHint.textContent = message
    lookHint.hidden = false
  },
  onHideHint() {
    lookHint.hidden = true
  },
})

const catchInput = createCatchInput({
  stage,
  pad: hold,
  active: () => started && !hidden,
  orientation: () => look.usesOrientation(),
  onPress() {
    catchArmed = true
    gripValid = true
  },
  onRelease() {
    catchArmed = false
    releaseQueued = true
  },
  onCancel() {
    catchArmed = false
    gripValid = false
    releaseQueued = false
  },
})

function formatHeading(degrees: number): string {
  const shown = Math.round(wrapDegrees(degrees)) % 360
  return `${shown.toString().padStart(3, '0')}°`
}

function frame(now: number): void {
  const frameDt = lastNow === 0 ? 0 : (now - lastNow) / 1000
  lastNow = now
  if (started && !hidden) {
    const steps = advanceClock(clock, frameDt)
    for (let i = 0; i < steps; i += 1) {
      stepWorld(world, FIXED_STEP_SECONDS)
      stepRally(rally, FIXED_STEP_SECONDS, {
        aimHeadingDeg: look.aim.headingDeg,
        catchArmed,
        release: i === 0 && releaseQueued,
        gripValid,
      })
    }
    releaseQueued = false
  } else {
    resetClock(clock)
  }
  hold.hidden = look.usesOrientation() || !coarsePointer
  const leftCue = rally.cues.find((cue) => cue.side === 'left')
  const rightCue = rally.cues.find((cue) => cue.side === 'right')
  paintEdge(edgeLeft, leftCue)
  paintEdge(edgeRight, rightCue)
  view.render(world, rally, look.aim.headingDeg, look.aim.pitchDeg, look.orientation())
  heading.textContent = formatHeading(look.aim.headingDeg)
  requestAnimationFrame(frame)
}

startButton.addEventListener('click', () => {
  look.start()
  started = true
  intro.hidden = true
  heading.hidden = false
  recenterButton.hidden = false
  lastNow = 0
  resetClock(clock)
})

recenterButton.addEventListener('pointerdown', (event) => {
  event.stopPropagation()
  event.preventDefault()
})
recenterButton.addEventListener('click', (event) => {
  event.stopPropagation()
  look.recenter()
})

window.addEventListener('keydown', (event) => {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
  if (event.key === 'r' || event.key === 'R') look.recenter()
})

document.addEventListener('visibilitychange', () => {
  hidden = document.hidden
  look.clearPointer()
  catchInput.cancel()
  resetClock(clock)
  lastNow = 0
})

requestAnimationFrame(frame)
