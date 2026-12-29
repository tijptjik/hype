<script lang="ts">
// COMPONENTS
import Fields from '#lib/bits/patterns/forms/formFeatureFields/FormFeatureFields.svelte'
// DOMAIN
import {
  normalizeLinkValue,
  displayLinkValue,
  propertyValueRegistry,
} from '#lib/properties/value.js'
// TYPES
import type { Property } from '#lib/db/zod/schema/property.types.js'

const property = {
  id: 'sources',
  key: 'sources',
  organisationId: null,
  hubId: null,
  projectId: null,
  scope: 'global',
  min: null,
  max: null,
  isTranslatable: false,
  isUserContributable: false,
  isDefaultEnabled: true,
  createdAt: '2026-01-01T00:00:00Z',
  modifiedAt: '2026-01-01T00:00:00Z',
  type: 'specifier',
  dataType: 'link',
  component: 'LinkField',
  cardinality: 'many',
  presentation: 'numberedReferences',
  i18n: {
    en: {
      propertyId: 'sources',
      locale: 'en',
      label: 'Sources',
      labelGen: false,
      placeholder: null,
      placeholderGen: false,
    },
  },
} satisfies Property
const key = 'fixture:feature-link-sections'
let value = $state(
  sessionStorage.getItem(key) ??
    JSON.stringify({
      version: 1,
      items: [
        {
          id: 'a',
          url: 'https://example.org/one',
          label: { en: 'First', zhHant: '一', zhHans: '壹' },
        },
        {
          id: 'b',
          url: 'https://example.org/two',
          label: { en: 'Second', zhHant: '二' },
        },
      ],
    }),
)
let awards = $state<Record<string, { value: string; valueGen: boolean }>>(
  JSON.parse(sessionStorage.getItem('fixture:awards') ?? '{}'),
)
let status = $state('')
function save() {
  try {
    const result = normalizeLinkValue(property, value)
    sessionStorage.setItem(key, result ?? '')
    sessionStorage.setItem(
      'fixture:awards',
      JSON.stringify(
        Object.fromEntries(
          Object.entries(awards).map(([locale, row]) => [
            locale,
            { ...row, value: propertyValueRegistry.list.normalize(row.value) ?? '' },
          ]),
        ),
      ),
    )
    const display = displayLinkValue(property, result, ['zhHans'])
    status =
      display.kind === 'links' && display.numbered
        ? display.links.map(link => link.label).join(' / ')
        : 'Invalid'
  } catch {
    status = 'Invalid'
  }
}
</script>
<button type="button" onclick={save}>Save fixture</button>
<output>{status}</output>
<Fields
  localeKey={location.search === '?zh' ? 'zhHant' : 'en'}
  locales={['en', 'zh-Hant', 'zh-Hans']}
  nonTranslatableItems={[{ property, value, onChange: next => (value = String(next)) }]}
  translatableSpecifierItems={[
    {
      propertyId: 'awards',
      property: {
        ...property,
        id: 'awards',
        key: 'awards',
        isTranslatable: true,
        dataType: 'list',
        component: 'ListField',
        presentation: 'text',
        i18n: { en: { ...property.i18n.en, label: 'Awards', propertyId: 'awards' } },
      },
      i18n: awards,
    },
  ]}
  onTranslate={async () => false}
  onToggleGenAI={() => {}}
  onResetLocale={() => {}}
  onValueChange={(_, locale, value) => (awards[locale] = { value, valueGen: false })}
/>
