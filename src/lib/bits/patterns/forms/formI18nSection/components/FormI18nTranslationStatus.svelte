<script lang="ts">
// NOTIFICATIONS
import { toast } from 'svelte-sonner'

let { message, floating = false }: { message: string; floating?: boolean } = $props()
let visible = $state(false)
$effect(() => {
  // Use the app's live notification region when the field heading contains actions.
  if (floating) {
    if (!message) return
    const id = toast.info(message, { duration: 3000 })
    return () => {
      toast.dismiss(id)
    }
  }
  visible = Boolean(message)
  if (!message) return
  const timer = setTimeout(() => {
    visible = false
  }, 3000)
  return () => clearTimeout(timer)
})
</script>

{#if !floating}
  <span
    role="status"
    aria-hidden={!visible}
    class="text-muted-foreground min-w-0 text-right text-xs transition-opacity duration-200 motion-reduce:transition-none"
    style:opacity={visible ? 1 : 0}
  >
    {message}
  </span>
{/if}
