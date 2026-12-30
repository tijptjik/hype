<script lang="ts">
// SVELTE
import { fade, fly } from 'svelte/transition'
import { cubicInOut } from 'svelte/easing'
import { prefersReducedMotion } from 'svelte/motion'
// SVELTEKIT
import { page } from '$app/state'
import { onNavigate } from '$app/navigation'
// CUSTOM
import RouteViewport from '#lib/bits/custom/transition/RouteViewport.svelte'
import LoadScreen from '#lib/bits/custom/loading/LoadScreen.svelte'
import { m } from '#lib/i18n.js'
// LAYOUT
import { AutoHide } from '../../autoHide'
import { Header, HeaderControlBar } from '../../header'
import { MinWidthGuard } from '../../minWidthGuard'
// TYPES
import type { HeaderProps } from '../../header'
import type { AdminShellProps } from '../app.types'

let {
  minWidth,
  title,
  description,
  widthLabel,
  icon = null,
  isReady,
  isContentReady = true,
  pending,
  isPrimaryPanelAutoHide = false,
  isAdminPanelOpen = false,
  onOpenVisual,
  onCloseVisual,
  headerProps,
  sidebar,
  settings,
  children,
}: AdminShellProps = $props()

/** Keep feature and catalogue detail instances mounted while their identity parameters change.
 * @param pathname Destination pathname. @returns View identity for route transitions.
 */
function viewportKey(pathname: string): string {
  // Keep the map, image and manual sizing across record steps. Creation owns a separate draft.
  if (/^\/admin\/features\/(?!new\/?$)[^/]+\/?$/.test(pathname))
    return '/admin/features/[feature]'
  return /^\/admin\/catalog\/(brand|group)\/[^/]+\/?$/.test(pathname)
    ? '/admin/catalog/[kind]/[code]'
    : pathname
}
let routeViewport = $state<ReturnType<typeof RouteViewport> | undefined>()
onNavigate(({ from, to }) => {
  if (viewportKey(from?.url.pathname ?? '') !== viewportKey(to?.url.pathname ?? ''))
    routeViewport?.prepareNavigation()
})

let mainElement = $state<HTMLElement | null>(null)
let mainEntered = $state(false)
let contentStart = $state<number | undefined>(undefined)

// Follow sidebar resizing so desktop tabs share the main panel's content gutter.
$effect(() => {
  if (!mainElement) return
  const element = mainElement
  const observer = new ResizeObserver(() => {
    contentStart = element.getBoundingClientRect().left
  })
  observer.observe(element)
  return () => observer.disconnect()
})

const resolvedHeaderProps = $derived({
  ...headerProps,
  id: headerProps.id ?? undefined,
  controlBar: null,
  contentStart,
})

const footerConfig = $derived(headerProps.footer ?? null)
</script>

<MinWidthGuard {minWidth} {title} {description} {widthLabel} {icon}>
  {#if isReady}
    <div
      data-admin-shell
      class="bits-theme relative flex h-full min-h-0 w-full min-w-0 overflow-hidden"
    >
      <div class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <!-- Reserve the full header height while its surface slides into place. -->
        <div
          class="relative z-10 shrink-0"
          in:fly|global={{
            y: '-100%',
            opacity: 1,
            duration: prefersReducedMotion.current ? 0 : 500,
            easing: cubicInOut,
          }}
        >
          <Header
            {...resolvedHeaderProps as HeaderProps}
            class={[headerProps.class, 'shrink-0 border-b border-border']
              .filter(Boolean)
              .join(' ')}
          />
        </div>
        <div class="bits-admin-shell flex-1">
          <AutoHide
            enabled={isPrimaryPanelAutoHide}
            isOpen={isAdminPanelOpen}
            {onOpenVisual}
            {onCloseVisual}
          >
            {@render sidebar()}
          </AutoHide>

          <!-- Mount and measure content immediately, but reveal it after the panels settle. -->
          <main
            bind:this={mainElement}
            class="bits-admin-shell__main"
            inert={!mainEntered}
            in:fade|global={{
              delay: prefersReducedMotion.current ? 0 : 500,
              duration: prefersReducedMotion.current ? 0 : 200,
            }}
            onintrostart={() => (mainEntered = false)}
            onintroend={() => (mainEntered = true)}
          >
            {#if isContentReady}
              <HeaderControlBar controlBar={headerProps.controlBar} />
              <RouteViewport
                bind:this={routeViewport}
                routeKey={viewportKey(page.url.pathname)}
              >
                {@render children()}
              </RouteViewport>
            {:else if pending}
              {@render pending()}
            {:else}
              <div class="flex h-full items-center justify-center" role="status">
                <span class="loading loading-ring loading-lg" aria-hidden="true"></span>
                <span class="sr-only">{m.resource_loading()}</span>
              </div>
            {/if}

            {#if isContentReady && footerConfig?.component}
              {@const Footer = footerConfig.component}
              <Footer {...footerConfig.props ?? {}} />
            {/if}
          </main>
        </div>
      </div>
      {@render settings()}
    </div>
  {:else}
    <LoadScreen color="accent" hubCode={page.data.hub?.code} />
  {/if}
</MinWidthGuard>
