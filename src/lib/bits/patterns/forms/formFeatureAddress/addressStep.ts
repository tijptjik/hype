/** Match read-only sections by role and values by field, repeated street and language.
 * @param root Current Feature form.
 * @returns Address blocks indexed independently of their order.
 */
function blocks(root: HTMLElement): Map<string, HTMLElement> {
  const result = new Map<string, HTMLElement>()
  for (const node of root.querySelectorAll<HTMLElement>(
    '[data-facet-id="location"] [data-address-details] [data-address-block]',
  ))
    result.set(node.dataset.addressBlock!, node)
  return result
}

/** Identify individual translations without including their labels or tooltips.
 * @param block Read-only section.
 * @returns Value spans by locale within each component.
 */
function values(block: HTMLElement): Map<string, HTMLElement> {
  const result = new Map<string, HTMLElement>()
  for (const row of block.querySelectorAll<HTMLElement>('dd[lang], p[lang]')) {
    const part = row.closest<HTMLElement>('[data-address-part]')?.dataset.addressPart
    const key = JSON.stringify([part, row.lang])
    let index = 0
    while (result.has(key + index)) index++
    const value = row.lastElementChild
    if (value instanceof HTMLElement) result.set(key + index, value)
  }
  return result
}

/** Retain only the previous read-only presentation for a deliberate step.
 * @param root Feature editor before the new record commits.
 * @param direction Stepper action.
 * @returns A single-use comparison against the rendered destination.
 */
export function captureAddressStep(
  root: HTMLElement,
  direction: 'previous' | 'next',
): () => void {
  const before = blocks(root)
  for (const ghost of root.querySelectorAll('[data-departing-address]')) ghost.remove()
  const distance = direction === 'next' ? 14 : -14
  const viewport = root.querySelector<HTMLElement>(
    '[data-facet-id="location"] [data-address-details]',
  )
  const bounds = viewport?.getBoundingClientRect()
  const rects = new Map(
    [...before].map(([key, node]) => [key, node.getBoundingClientRect()]),
  )
  return () => {
    if (!root.isConnected) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const after = blocks(root)
    for (const [key, node] of after) {
      const old = before.get(key)
      if (!old) {
        node.animate(
          [
            { opacity: 0, transform: `translateX(${distance}px)` },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 160, easing: 'ease-out' },
        )
        continue
      }
      const prior = values(old)
      for (const [id, value] of values(node)) {
        if (prior.get(id)?.firstChild?.textContent === value.firstChild?.textContent)
          continue
        value.animate([{ opacity: 0.55 }, { opacity: 1 }], {
          duration: 140,
          easing: 'ease-out',
        })
      }
    }
    // A departing section is inert and clipped to the old scrollport. Never animate a live form control.
    if (!bounds) return
    for (const [key, node] of before) {
      const rect = rects.get(key)
      if (
        after.has(key) ||
        !rect ||
        rect.bottom <= bounds.top ||
        rect.top >= bounds.bottom
      )
        continue
      const ghost = node.cloneNode(true) as HTMLElement
      ghost.inert = true
      ghost.dataset.departingAddress = ''
      ghost.removeAttribute('data-address-block')
      for (const child of ghost.querySelectorAll('[id]')) child.removeAttribute('id')
      Object.assign(ghost.style, {
        position: 'fixed',
        pointerEvents: 'none',
        zIndex: '1',
        margin: '0',
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        background: 'var(--color-panel)',
        clipPath: `inset(${Math.max(0, bounds.top - rect.top)}px 0 ${Math.max(0, rect.bottom - bounds.bottom)}px 0)`,
      })
      root.append(ghost)
      const exit = ghost.animate(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: `translateX(${-distance}px)` },
        ],
        { duration: 110, easing: 'ease-in' },
      )
      exit.onfinish = exit.oncancel = () => ghost.remove()
    }
  }
}
