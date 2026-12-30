<script lang="ts">
// ICONS
import Book from 'virtual:icons/lucide/book-open'
import Coffee from 'virtual:icons/lucide/coffee'
import Restaurant from 'virtual:icons/lucide/utensils'
import Bar from 'virtual:icons/lucide/martini'
import Hotel from 'virtual:icons/lucide/bed'
import Medical from 'virtual:icons/lucide/cross'
import School from 'virtual:icons/lucide/graduation-cap'
// COMPONENTS
import LocationIcon from '#lib/bits/custom/locationIcon/LocationIcon.svelte'

let { categories }: { categories?: string[] } = $props()

// Use only the preview's most specific known category, then its parents.
const icons = new Map<string, typeof Book>([
  ['bookstore', Book],
  ['library', Book],
  ['books_music_and_video_store', Book],
  ['coffee_shop', Coffee],
  ['cafe', Coffee],
  ['restaurant', Restaurant],
  ['food_and_drink', Restaurant],
  ['bar', Bar],
  ['hotel', Hotel],
  ['hospital', Medical],
  ['pharmacy', Medical],
  ['school', School],
  ['education', School],
])
const category = $derived(categories?.find(name => icons.has(name)))
const Icon = $derived(category ? icons.get(category) : undefined)
</script>

{#if Icon}
  <Icon class="size-5" aria-hidden="true" data-place-category={category} />
{:else}
  <LocationIcon kind={categories ? 'establishment' : 'building'} class="size-5" />
{/if}
