import { wrapDegrees } from './angles'
import { createLook } from './input/look'
import { createView } from './render/scene'
import { advanceClock, createClock, resetClock } from './sim/clock'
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

hint.textContent = window.matchMedia('(pointer: fine)').matches
  ? 'Click the view, then move the mouse. Esc releases the cursor. R recenters.'
  : 'Turn the phone to look. Start allows motion.'

const world = createWorld()
const clock = createClock()
let started = false
let hidden = document.hidden
let lastNow = 0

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

function formatHeading(degrees: number): string {
  const shown = Math.round(wrapDegrees(degrees)) % 360
  return `${shown.toString().padStart(3, '0')}°`
}

function frame(now: number): void {
  const frameDt = lastNow === 0 ? 0 : (now - lastNow) / 1000
  lastNow = now
  if (started && !hidden) {
    const steps = advanceClock(clock, frameDt)
    for (let i = 0; i < steps; i += 1) stepWorld(world, FIXED_STEP_SECONDS)
  } else {
    resetClock(clock)
  }
  view.render(world, look.aim.headingDeg, look.aim.pitchDeg, look.orientation())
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
  resetClock(clock)
  lastNow = 0
})

requestAnimationFrame(frame)
