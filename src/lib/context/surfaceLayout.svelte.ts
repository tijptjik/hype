// SVELTE
import { getContext, setContext } from 'svelte'
// LAYOUT
import {
  getMenuClearanceHeight,
  getMenuReservedHeight,
} from '#lib/bits/patterns/bars/appMenu/appMenu.layout.js'
import { contentPadding } from '#lib/map/contentViewport.js'
import { PANEL_WIDTH } from '#lib/constants.js'
// CONTEXT
import { PanelController } from './panels.svelte.js'
import type { ResponsiveCtx } from './responsive.svelte.js'

const SURFACE_LAYOUT_KEY = Symbol('surface-layout')

/** Geometry belonging to one surface, independent of root measurement lifetime. */
export class SurfaceLayout {
  stackRadius = $state(0)
  main = $state({ width: 0, height: 0 })
  constructor(
    readonly responsive: ResponsiveCtx,
    readonly panels = new PanelController(),
  ) {}

  get menuClearanceHeight(): number {
    return getMenuClearanceHeight(
      this.responsive.window.width,
      this.responsive.window.height,
      this.getEffectiveAppMainWidth(),
    )
  }

  get menuReservedHeight(): number {
    return getMenuReservedHeight(
      this.responsive.window.width,
      this.responsive.window.height,
      this.getEffectiveAppMainWidth(),
    )
  }

  /** Desktop panels cover the map. Mobile sheets dismiss to reveal its full width. */
  private get mapInsets(): { left: number; right: number } {
    return {
      left:
        !this.responsive.isMobile && this.panels.isLeftPanelOpen() ? PANEL_WIDTH : 0,
      right:
        !this.responsive.isMobile && this.panels.isRightPanelOpen() ? PANEL_WIDTH : 0,
    }
  }

  /** Centers overlays in the space remaining beside panels. @returns Horizontal offset in pixels. */
  getAppMainOffsetX(): number {
    const { left, right } = this.mapInsets
    return (left - right) / 2
  }

  /** Subtracts logical desktop panels from the measured main region. @returns Available content width in pixels. */
  getEffectiveAppMainWidth(): number {
    const { left, right } = this.mapInsets
    return Math.max(0, this.main.width - left - right)
  }

  /** Fits markers inside the same open area as the public map controls. */
  get mapPadding(): ReturnType<typeof contentPadding> {
    const { left, right } = this.mapInsets
    return contentPadding(
      this.main.width || this.responsive.window?.width || 0,
      this.main.height || this.responsive.window?.height || 0,
      left,
      right,
      this.stackRadius,
    )
  }

  /** Updates this surface main region. @param width Measured width. @param height Measured height. @returns Nothing. */
  setMainDimensions(width: number, height: number): void {
    if (this.main.width !== width) {
      this.main.width = width
    }

    if (this.main.height !== height) {
      this.main.height = height
    }
  }
}

/** Provides surface geometry without importing resource orchestration. @param layout Surface-owned model. @returns The supplied model. */
export function setSurfaceLayoutCtx(layout: SurfaceLayout): SurfaceLayout {
  return setContext(SURFACE_LAYOUT_KEY, layout)
}

/** Resolves geometry when rendered inside a surface. @returns Surface layout, or undefined for standalone presentation. */
export function getSurfaceLayoutCtx(): SurfaceLayout | undefined {
  return getContext<SurfaceLayout | undefined>(SURFACE_LAYOUT_KEY)
}
