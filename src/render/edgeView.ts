import { cueStrength, type EdgeCue } from '../sim/cue'

export function paintEdge(element: HTMLElement, cue: EdgeCue | undefined): void {
  if (!cue) {
    element.style.opacity = '0'
    return
  }
  const strength = cueStrength(cue)
  const red = (cue.color >> 16) & 255
  const green = (cue.color >> 8) & 255
  const blue = cue.color & 255
  element.style.setProperty('--glow', `rgba(${red}, ${green}, ${blue}, 0.92)`)
  element.style.opacity = String(0.12 + strength * 0.78)
  const thick = `${10 + strength * 24}%`
  if (cue.side === 'left' || cue.side === 'right') {
    element.style.width = thick
    element.style.height = '100%'
  } else if (cue.side === 'top' || cue.side === 'bottom') {
    element.style.width = '100%'
    element.style.height = thick
  } else {
    element.style.width = thick
    element.style.height = thick
  }
}
