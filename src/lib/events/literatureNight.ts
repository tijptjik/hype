// DOMAIN
import { eventContent, type EventContent } from './model'

// Source: ELN 2027 programme inventory. The times are illustrative and all records are drafts.
const readings = [
  ['CZ', 'Ceilings', ''],
  ['FR', 'Jacaranda', 'Parenthèses'],
  ['DE', 'Hey, Good Morning, How Are You?', 'Print Art Contemporary'],
  ['HU', 'Herscht 07769', 'Wyndham Social · Social Commons'],
  ['IE', 'Land', 'Bookazine Landmark'],
  ['IT', 'The Letter Carrier', ''],
  ['NL', 'Listen', 'Wyndham Social · Exhibition area'],
  ['ES', 'The Family', 'Spanish World'],
  ['UA', 'Felix Austria', 'Bookazine Social'],
] as const

/** Build a draft European Literature Night with explicit, reviewed Feature assignments.
 * @param venues Feature IDs keyed by country code, never inferred from a name or old slot number
 * @returns Parent followed by its nine slots in insertion order
 */
export function literatureNight(
  venues: Record<string, string[]> = {},
): { id: string; content: EventContent }[] {
  const id = 'eln-2027-02-20'
  const date = '2027-02-20T'
  const slots = readings.map(([code, title, venue], i) => {
    const hour = 18 + Math.floor(i / 3)
    return {
      id: id + '-' + code,
      content: eventContent.parse({
        type: 'event',
        parentId: id,
        featureIds: venues[code] ?? [],
        status: 'draft',
        start: date + hour + ':00',
        end: date + hour + ':45',
        translations: { en: { title, description: venue || 'Venue to be confirmed' } },
      }),
    }
  })
  return [
    {
      id,
      content: eventContent.parse({
        type: 'programme',
        status: 'draft',
        start: date + '18:00',
        end: date + '21:00',
        featureIds: [...new Set(slots.flatMap(slot => slot.content.featureIds))],
        translations: {
          en: {
            title: 'European Literature Night',
            description: 'Nine readings across Hong Kong. Demonstration times only.',
          },
          'zh-hant': { title: '歐洲文學之夜' },
        },
      }),
    },
    ...slots,
  ]
}
