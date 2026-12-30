<script lang="ts">
// SVELTE
import type { Snippet } from 'svelte'
// BITS
import { Popover } from 'bits-ui'
// ICONS
import HelpIcon from 'virtual:icons/proicons/question-circle'

let {
  label,
  accessibleName,
  children,
}: { label: string; accessibleName?: string; children: Snippet } = $props()
let open = $state(false)
const id = $props.id()
</script>

<Popover.Root bind:open>
  <Popover.Trigger
    type="button"
    openOnHover
    openDelay={200}
    aria-label={accessibleName ?? `Help with ${label}`}
    aria-describedby={open ? id : undefined}
    onfocus={event => {
      if (event.currentTarget.matches(':focus-visible')) open = true
    }}
    onblur={() => (open = false)}
    class="text-muted-foreground hover:text-foreground hover:bg-foreground/5 focus-visible:outline-primary inline-grid size-8 shrink-0 place-items-center rounded-full"
    ><HelpIcon class="size-4" aria-hidden="true" /></Popover.Trigger
  >
  <Popover.Portal>
    <Popover.Content
      sideOffset={5}
      collisionPadding={12}
      align="start"
      aria-label={label}
      trapFocus={false}
      onOpenAutoFocus={event => event.preventDefault()}
      onCloseAutoFocus={event => event.preventDefault()}
      class="bg-panel text-foreground border-foreground/10 z-50 w-80 max-w-[calc(100vw-1.5rem)] rounded-xl border p-4 text-sm leading-5 shadow-[var(--shadow-popover)]"
    >
      <div {id} class="space-y-2">{@render children()}</div>
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>
