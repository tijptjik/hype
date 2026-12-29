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
