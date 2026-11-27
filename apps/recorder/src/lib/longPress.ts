/** Open a contextual sheet after a stationary press, right click or keyboard menu command.
 * @param node Gesture surface, which may contain ordinary buttons.
 * @param open Current action, or undefined when unavailable.
 * @returns Svelte action lifecycle.
 */
export function longPress(node: HTMLElement, open: (() => void) | undefined) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let origin: PointerEvent | undefined
  let held = false
  function cancel(): void {
    clearTimeout(timer)
    origin = undefined
  }
  function down(event: PointerEvent): void {
    cancel()
    held = false
    if (!open || event.button !== 0 || (event.pointerType && !event.isPrimary)) return
    origin = event
    timer = setTimeout(() => {
      held = true
      open?.()
    }, 400)
  }
  function move(event: PointerEvent): void {
    if (
      origin &&
      Math.hypot(event.clientX - origin.clientX, event.clientY - origin.clientY) > 12
    )
      cancel()
  }
  function context(event: MouseEvent): void {
    if (!open) return
    event.preventDefault()
    cancel()
    if (!held) open()
    held = true
  }
  function key(event: KeyboardEvent): void {
    if (
      open &&
      (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))
    ) {
      event.preventDefault()
      open()
    }
  }
  function click(event: MouseEvent): void {
    if (held && event.detail !== 0) {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    held = false
  }
  const events = new AbortController()
  const options = { signal: events.signal }
  node.addEventListener('pointerdown', down, options)
  node.addEventListener('pointermove', move, options)
  for (const type of [
    'pointerleave',
    'pointerup',
    'pointercancel',
    'lostpointercapture',
  ])
    node.addEventListener(type, cancel, options)
  node.addEventListener('contextmenu', context, options)
  node.addEventListener('keydown', key, options)
  node.addEventListener('click', click, { ...options, capture: true })
  return {
    update(next: typeof open) {
      open = next
    },
    destroy() {
      cancel()
      events.abort()
    },
  }
}
