import { wrapDegrees } from './angles'
import { createCatchInput } from './input/catch'
import { createLook } from './input/look'
import { paintEdge } from './render/courtView'
import { createView } from './render/scene'
import { advanceClock, createClock, resetClock } from './sim/clock'
import { CUE_SIDES, adjustBalls, createRally, resetFortress, stepRally } from './sim/rally'
import { SEATS, cornerCue, createFourCorners, stepFourCorners } from './sim/fourCorners'
import { FIXED_STEP_SECONDS, PITCH_LIMIT_DEG, PITCH_LIMIT_ELEVATED_DEG } from './tuning'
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
const controls = required('#controls', HTMLElement)
const recenterButton = required('#recenter', HTMLButtonElement)
const heightButton = required('#height', HTMLButtonElement)
const resetButton = required('#reset', HTMLButtonElement)
const fewerButton = required('#fewer', HTMLButtonElement)
const moreButton = required('#more', HTMLButtonElement)
const ballCount = required('#ball-count', HTMLElement)
const hold = required('#hold', HTMLButtonElement)
const breach = required('#breach', HTMLElement)
const mode = required('#mode', HTMLButtonElement)
const matchStatus = required('#match-status', HTMLElement)
const edges = new Map(CUE_SIDES.map((side) => [side, required(`#edge-${side}`, HTMLElement)]))
const coarsePointer = window.matchMedia('(pointer: coarse)').matches

hint.textContent = window.matchMedia('(pointer: fine)').matches
  ? 'Click the view, then move the mouse. Hold Space to catch. + and − change the fireballs, up to six. V changes height. X resets the domes. R recenters.'
  : 'Turn the phone to look. Hold the glass to catch. + and − change the fireballs. Height and Reset stay off the glass.'

const rally = createRally()
let match: ReturnType<typeof createFourCorners> | null = null
const clock = createClock()
let started = false
let hidden = document.hidden
let lastNow = 0
let catchArmed = false
let gripValid = false
let releaseQueued = false
let elevated = false

function applyBalls(delta: number): void {
  if (match) {
    const target = Math.max(1, Math.min(2, match.ballLimit + delta))
    if (target === match.ballLimit) return
    if (target < match.ballLimit) restart()
    match.ballLimit = target
    ballCount.textContent = String(target)
    return
  }
  adjustBalls(rally, delta)
  ballCount.textContent = String(rally.ballLimit)
}

function restart(): void {
  catchInput.cancel()
  if (!match) {
    resetFortress(rally)
    return
  }
  const limit = match.ballLimit
  match = createFourCorners()
  match.ballLimit = limit
}

function applyHeight(next: boolean): void {
  elevated = next
  const limit = next ? PITCH_LIMIT_ELEVATED_DEG : PITCH_LIMIT_DEG
  look.aim.pitchLimitDeg = limit
  look.aim.pitchDeg = Math.min(limit, Math.max(-limit, look.aim.pitchDeg))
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
      if (match) stepFourCorners(match, FIXED_STEP_SECONDS, {
        aim: look.aim.headingDeg, armed: catchArmed,
        release: i === 0 && releaseQueued, grip: gripValid,
      })
      else stepRally(rally, FIXED_STEP_SECONDS, {
        aimHeadingDeg: look.aim.headingDeg,
        aimPitchDeg: look.aim.pitchDeg,
        elevated,
        catchArmed,
        release: i === 0 && releaseQueued,
        gripValid,
      })
    }
    if (steps > 0) releaseQueued = false
  } else {
    resetClock(clock)
  }
  hold.hidden = look.usesOrientation() || !coarsePointer
  const cue = match ? cornerCue(match, SEATS[0]!.heading + look.aim.headingDeg) : undefined
  for (const [side, element] of edges) {
    paintEdge(element, match ? (cue?.side === side ? cue : undefined)
      : rally.cues.find((warning) => warning.side === side))
  }
  breach.hidden = Boolean(match) || !rally.breach
  const result = match?.winner != null
    ? match.winner === 0 ? 'You hold the court' : `${SEATS[match.winner]!.name} holds the court`
    : match && !match.corners[0]!.alive ? 'Dome breached · spectating' : ''
  if (matchStatus.textContent !== result) matchStatus.textContent = result
  matchStatus.hidden = !result
  view.render(rally, look.aim.headingDeg, look.aim.pitchDeg, look.orientation(), elevated, match)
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

for (const button of [mode, recenterButton, heightButton, resetButton, fewerButton, moreButton]) {
  button.addEventListener('pointerdown', stopPlay)
}

mode.addEventListener('click', (event) => {
  event.stopPropagation()
  catchInput.cancel()
  match = match ? null : createFourCorners()
  mode.textContent = match ? 'Fortress' : 'Four Corners'
  heightButton.hidden = Boolean(match)
  ballCount.textContent = String(match?.ballLimit ?? rally.ballLimit)
  look.recenter()
})

recenterButton.addEventListener('click', (event) => {
  event.stopPropagation()
  look.recenter()
})

heightButton.addEventListener('click', (event) => {
  event.stopPropagation()
  applyHeight(!elevated)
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
  if ((event.key === 'v' || event.key === 'V') && !match) applyHeight(!elevated)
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

requestAnimationFrame(frame)
