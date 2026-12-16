import { wrapDegrees } from './angles'
import { createCatchInput } from './input/catch'
import { courtPitch, lookPitch } from './input/aim'
import { createLook } from './input/look'
import { paintEdge } from './render/edgeView'
import { createView } from './render/scene'
import { advanceClock, createClock, resetClock } from './sim/clock'
import { CUE_SIDES } from './sim/cue'
import { SEATS, cornerCue, createFourCorners, stepFourCorners } from './sim/fourCorners'
import { MAX_BALLS, DORMANCY_SECONDS, FIXED_STEP_SECONDS, PITCH_LIMIT_DEG, CROWN } from './tuning'
import './style.css'

function lockViewportScale(): void {
  const blockPinch = (event: Event) => event.preventDefault()
  document.addEventListener('gesturestart', blockPinch)
  document.addEventListener('gesturechange', blockPinch)
  document.addEventListener('gestureend', blockPinch)
  document.addEventListener('touchmove', (event) => {
    if (event.touches.length > 1) event.preventDefault()
  }, { passive: false })
  let lastTap = 0
  document.addEventListener('touchend', (event) => {
    const now = Date.now()
    if (now - lastTap < 300) event.preventDefault()
    lastTap = now
  }, { passive: false })
}

lockViewportScale()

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
const controls = required('#controls', HTMLElement)
const recenterButton = required('#recenter', HTMLButtonElement)
const heightButton = required('#height', HTMLButtonElement)
const resetButton = required('#reset', HTMLButtonElement)
const fewerButton = required('#fewer', HTMLButtonElement)
const moreButton = required('#more', HTMLButtonElement)
const ballCount = required('#ball-count', HTMLElement)
const hold = required('#hold', HTMLButtonElement)
const matchStatus = required('#match-status', HTMLElement)
const edges = new Map(CUE_SIDES.map((side) => [side, required(`#edge-${side}`, HTMLElement)]))
const coarsePointer = window.matchMedia('(pointer: coarse)').matches

hint.textContent = window.matchMedia('(pointer: fine)').matches
  ? `Click the view, then move the mouse. Hold Space 0.3s before impact to catch. + adds orbs up to ${MAX_BALLS}. V toggles height. X starts another round. R recenters.`
  : `Turn the phone to look. Hold the glass 0.3s before impact to catch. + adds orbs up to ${MAX_BALLS}. Height, Reset, and Recenter stay off the glass.`

let match = createFourCorners()
let finalFade = 0
let elevated = true
const clock = createClock()
let started = false
let hidden = document.hidden
let lastNow = 0
let catchArmed = false
let gripValid = false
let releaseQueued = false

function applyBalls(delta: number): void {
  const target = Math.max(1, Math.min(MAX_BALLS, match.ballLimit + delta))
  if (target === match.ballLimit) return
  if (target < match.ballLimit) restart()
  match.ballLimit = target
  ballCount.textContent = String(target)
  fewerButton.disabled = target === 1
  moreButton.disabled = target === MAX_BALLS
}

function restart(): void {
  catchInput.cancel()
  const limit = match.ballLimit
  match = createFourCorners()
  finalFade = 0
  match.ballLimit = limit
  match.elevated = elevated
}

function applyHeight(next: boolean): void {
  elevated = next
  match.elevated = next
  const limit = next ? CROWN.input : PITCH_LIMIT_DEG
  look.aim.pitchLimitDeg = limit
  look.aim.pitchDeg = lookPitch(look.aim.pitchDeg,limit)
  heightButton.setAttribute('aria-pressed', String(next))
  heightButton.textContent = next ? 'Height on' : 'Height'
}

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
    // A hidden tab may resume with a new press before the next simulation step.
    const prep = match.corners[0].preparation
    if (prep && prep.ended === undefined) prep.ended = match.elapsed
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
  const pitch = courtPitch(look.aim.pitchDeg,elevated)
  if (started && !hidden) {
    const steps = advanceClock(clock, frameDt)
    for (let i = 0; i < steps; i += 1) {
      // Finish the final fold without advancing the winning rally.
      if (match.winner !== null) {
        finalFade = Math.min(DORMANCY_SECONDS, finalFade + (steps-i)*FIXED_STEP_SECONDS)
        break
      }
      stepFourCorners(match, FIXED_STEP_SECONDS, {
        aim: look.aim.headingDeg, pitch, elevated,
        armed: catchArmed, release: i === 0 && releaseQueued, grip: gripValid,
      })
    }
    if (steps > 0) releaseQueued = false
  } else {
    resetClock(clock)
  }
  hold.hidden = look.usesOrientation() || !coarsePointer
  const cue = cornerCue(match, SEATS[0]!.heading + look.aim.headingDeg, pitch)
  for (const [side, element] of edges) {
    paintEdge(element, cue?.side === side ? cue : undefined)
  }
  const result = match.winner != null
    ? match.winner === 0 ? 'You hold the court' : `${SEATS[match.winner]!.name} holds the court`
    : !match.corners[0]!.alive ? 'Dome breached · spectating' : ''
  if (matchStatus.textContent !== result) matchStatus.textContent = result
  matchStatus.hidden = !result
  view.render(look.aim.headingDeg, pitch, match, finalFade)
  heading.textContent = formatHeading(look.aim.headingDeg)
  requestAnimationFrame(frame)
}

startButton.addEventListener('click', () => {
  look.start()
  started = true
  intro.hidden = true
  heading.hidden = false
  controls.hidden = false
  lastNow = 0
  resetClock(clock)
})

function stopPlay(event: Event): void {
  event.stopPropagation()
  event.preventDefault()
}

for (const button of [heightButton, recenterButton, resetButton, fewerButton, moreButton]) {
  button.addEventListener('pointerdown', stopPlay)
}

heightButton.addEventListener('click', (event) => {
  event.stopPropagation()
  applyHeight(!elevated)
})

recenterButton.addEventListener('click', (event) => {
  event.stopPropagation()
  look.recenter()
})

resetButton.addEventListener('click', (event) => {
  event.stopPropagation()
  restart()
})

fewerButton.addEventListener('click', (event) => {
  event.stopPropagation()
  applyBalls(-1)
})

moreButton.addEventListener('click', (event) => {
  event.stopPropagation()
  applyBalls(1)
})

window.addEventListener('keydown', (event) => {
  if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
  if (event.key === 'r' || event.key === 'R') look.recenter()
  if (event.key === 'v' || event.key === 'V') applyHeight(!elevated)
  if (event.key === 'x' || event.key === 'X') restart()
  if (event.key === '+' || event.key === '=') applyBalls(1)
  if (event.key === '-' || event.key === '_') applyBalls(-1)
})

document.addEventListener('visibilitychange', () => {
  hidden = document.hidden
  look.clearPointer()
  catchInput.cancel()
  resetClock(clock)
  lastNow = 0
})

applyHeight(true)
fewerButton.disabled = true
requestAnimationFrame(frame)
