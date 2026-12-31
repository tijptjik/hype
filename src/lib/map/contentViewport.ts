// TYPES
import type { PaddingOptions } from 'maplibre-gl'

/**
 * Reserve the visible panel strips, then leave room for marker radii and map controls.
 * @param width Full map width in CSS pixels.
 * @param height Full map height in CSS pixels.
 * @param left Width of the left overlay, zero on full-screen mobile panels.
 * @param right Width of the right overlay.
 * @param stackRadius Largest visible horizontal stack extent in pixels.
 * @returns Non-persistent MapLibre fit padding, bounded for compact windows.
 */
export function contentPadding(
  width: number,
  height: number,
  left: number,
  right: number,
  stackRadius = 0,
): Required<PaddingOptions> {
  const available = Math.max(0, width - left - right)
  const gutter = Math.min(
    96,
    Math.max(52, stackRadius + 2, Math.round(available * 0.1)),
    Math.floor(available / 4),
  )
  const vertical = Math.min(144, Math.round(height * 0.24))
  return { left: left + gutter, right: right + gutter, top: vertical, bottom: vertical }
}
