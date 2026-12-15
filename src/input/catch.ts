export type CatchInput = {
  cancel: () => void
}

export function createCatchInput(options: {
  stage: HTMLElement
  pad: HTMLElement
  active: () => boolean
  orientation: () => boolean
  onPress: () => void
  onRelease: () => void
  onCancel: () => void
}): CatchInput {
  let pressed = false

  function press(event?: Event): void {
    if (!options.active() || pressed) return
    pressed = true
    options.onPress()
    event?.preventDefault()
  }

  function release(): void {
    if (!pressed) return
    pressed = false
    options.onRelease()
  }

  window.addEventListener('keydown', (event) => {
    if (event.code !== 'Space' || event.repeat || !options.active()) return
    event.preventDefault()
    press(event)
  })
  window.addEventListener('keyup', (event) => {
    if (event.code !== 'Space') return
    release()
  })

  const watch = (element: HTMLElement, enabled: () => boolean) => {
    element.addEventListener('pointerdown', (event) => {
      if (!enabled()) return
      const target = event.target
      if (target instanceof Element && target.closest('#recenter, #height, #reset')) return
      if (element === options.stage && target instanceof Element && target.closest('#hold')) return
      press(event)
    })
    element.addEventListener('pointerup', () => {
      if (!enabled()) return
      release()
    })
    element.addEventListener('pointercancel', () => {
      if (!enabled()) return
      pressed = false
      options.onCancel()
    })
  }

  watch(options.stage, () => options.orientation())
  watch(options.pad, () => options.active())

  return {
    cancel() {
      pressed = false
      options.onCancel()
    },
  }
}
