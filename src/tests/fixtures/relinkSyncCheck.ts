// SVELTE
import { mount, tick } from 'svelte'
import '#lib/styles/app.css'
// LOCATION
import DraftSearch from '#lib/bits/patterns/forms/featureLocation/DraftFeatureLocationSearch.svelte'
import {
  emptyFeatureAddress,
  setAddressOverride,
} from '#lib/addresses/featureAddress.js'
import type { DraftLocationSearchResult } from '#lib/bits/patterns/forms/featureLocation/draftLocationSearch.types.js'

const target = document.getElementById('app')!
const currentAddress = setAddressOverride(
  emptyFeatureAddress(),
  'en',
  'streetName',
  'Reviewed Lane',
)
currentAddress.coordinates = [114, 22]
const original: DraftLocationSearchResult = {
  id: 'fixture',
  kind: 'establishment',
  names: { en: 'Reviewed shop' },
  identity: { locationId: 'fixture', revisionId: 'r1', ssId: 'source' },
  address: currentAddress,
}
let staged: DraftLocationSearchResult =
  JSON.parse(sessionStorage.getItem('choice') ?? 'null') ?? original
const stage = (next: DraftLocationSearchResult) => {
  staged = next
  target.dataset.intent = JSON.stringify(next)
}
const search = mount(DraftSearch, {
  target,
  props: {
    active: true,
    focusRequest: 0,
    resolutionOrigin: 'existing-feature',
    currentAddress,
    onSelect: stage,
    onUnlink: stage,
  },
})
await tick()
stage(staged)
search.restoreProgress({
  ...search.getProgress(),
  selected: staged,
  accepted: true,
  linked: staged.recordMode !== 'manual',
})
document.getElementById('save')!.onclick = () =>
  sessionStorage.setItem('choice', JSON.stringify(staged))
