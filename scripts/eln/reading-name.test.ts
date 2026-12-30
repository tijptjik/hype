// TEST
import { expect, test } from 'bun:test'
// DOMAIN
import { featureTemplateTitles } from '../../src/lib/templates/featureValues'
import { DisplayTemplateDefinitionSchema } from '../../src/lib/templates/registry'
// TYPES
import type { FeatureRevisionContent } from '../../src/lib/revisions/featureContent'

const definition = DisplayTemplateDefinitionSchema.parse(
  await Bun.file(import.meta.dir + '/reading-name.json').json(),
)

test('ELN reading names track Book title alone', () => {
  const render = (country?: string, title?: string, author?: string) => {
    const field = (value?: string, option?: string) => ({
      selection: {
        value,
        definition: {
          component: option ? 'SelectField' : 'InputField',
          selectedOption: option && { translations: { en: { value: option } } },
        },
      },
      translations: {},
    })
    const content = {
      profile: {},
      placement: {},
      translations: { en: { title: { value: 'Fallback' }, address: {} } },
      properties: {
        j608565AMXfN: field(undefined, country),
        eln_bookTitle: field(title),
        PLifDO417BbU: field(author),
        eln_readerName: field('Reader'),
      },
    } as unknown as FeatureRevisionContent
    return featureTemplateTitles(content, definition).en
  }
  expect(render('France', 'Jacaranda', 'Gaël Faye')).toBe('Jacaranda')
  expect(render('France', 'Revised book', 'Gaël Faye')).toBe('Revised book')
  expect(render('Germany', 'Jacaranda', 'Another credit')).toBe('Jacaranda')
  expect(render('France', undefined, 'Author')).toBe('')
  expect(render(undefined, 'Jacaranda')).toBe('Jacaranda')
})

test('the all-edition rule follows edits and preserves local bases and overrides', async () => {
  const migration = await Bun.file(
    import.meta.dir + '/../../migrations/0322_eln_book_title_names.sql',
  ).text()
  // Exercise the actual locale expressions installed by the migration.
  const locales = Object.fromEntries(
    [...migration.matchAll(/'(en|zh-hant|zh-hans)','(\{\{[^']+\}\})'/g)].map(
      ([, tag, expression]) => [tag, expression],
    ),
  )
  expect(Object.keys(locales).sort()).toEqual(['en', 'zh-hans', 'zh-hant'])
  const rule = DisplayTemplateDefinitionSchema.parse({ ...definition, locales })
  const translation = (value: string, nameOverride?: string) => ({
    title: { value },
    address: {},
    nameOverride,
  })
  const selection = { value: 'Book', definition: { component: 'InputField' } }
  const content = {
    profile: {
      nameTemplate: {
        rule: {
          base: 'feature',
          conditions: [],
          registry: { id: definition.code, version: 4 },
        },
      },
    },
    placement: {},
    translations: {
      en: translation('Original'),
      'zh-hant': translation('原名'),
      'zh-hans': translation('原名', '指定名称'),
      fr: translation('Titre'),
    },
    properties: { eln_bookTitle: { selection, translations: {} } },
  } as unknown as FeatureRevisionContent
  expect(featureTemplateTitles(content, rule)).toEqual({
    en: 'Book',
    'zh-hant': 'Book',
    'zh-hans': '指定名称',
    fr: 'Titre',
  })
  selection.value = 'Revised'
  expect(featureTemplateTitles(content, rule).en).toBe('Revised')
  selection.value = '   '
  expect(featureTemplateTitles(content, rule)['zh-hant']).toBe('原名')
  delete content.properties.eln_bookTitle
  expect(featureTemplateTitles(content, rule).en).toBe('Original')
})
