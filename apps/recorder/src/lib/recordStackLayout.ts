/** Lay out map thumbnails in centered rows within the available map width.
 * @param count Number of records at the marker.
 * @param availableWidth Map width after reserving the edge margins.
 * @returns Gallery and card dimensions, and each card's offset from the top left.
 */
export function researchStackLayout(count: number, availableWidth: number) {
  const columns = count > 16 ? 6 : count > 6 ? 4 : Math.min(count, 2)
  const gap = 4
  const cardWidth = Math.max(
    1,
    Math.min(64, Math.floor((availableWidth + gap) / Math.max(1, columns)) - gap),
  )
  const cardHeight = Math.round((cardWidth * 72) / 64)
  const width = Math.max(0, columns * (cardWidth + gap) - gap)
  // Small odd piles retain the single centered card above their paired rows.
  const topSingle = count > 1 && count <= 6 && count % 2 === 1 ? 1 : 0
  const rows = topSingle + Math.ceil((count - topSingle) / Math.max(1, columns))
  const positions = Array.from({ length: count }, (_, index) => {
    if (topSingle && index === 0) return { x: (width - cardWidth) / 2, y: 0 }
    const offset = index - topSingle
    const row = Math.floor(offset / columns)
    const rowCount = Math.min(columns, count - topSingle - row * columns)
    return {
      x: ((columns - rowCount) / 2 + (offset % columns)) * (cardWidth + gap),
      y: (topSingle + row) * (cardHeight + gap),
    }
  })
  return {
    width,
    height: Math.max(0, rows * (cardHeight + gap) - gap),
    cardWidth,
    cardHeight,
    positions,
  }
}
