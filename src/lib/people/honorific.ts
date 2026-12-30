// I18N
import { contentStorageTag } from '../i18n/contentRecords'

type Text = Record<string, string>
type Entry = readonly [
  group: string,
  en: string,
  traditional: string,
  simplified: string,
  meaning?: string,
]
const catalogue: Entry[] = [
  ['Everyday', 'Mr', '先生', '先生'],
  ['Everyday', 'Ms', '女士', '女士'],
  ['Everyday', 'Mrs', '太太', '太太'],
  ['Everyday', 'Miss', '小姐', '小姐'],
  ['Everyday', 'Madam', '女士', '女士'],
  ['Academic', 'Prof', '教授', '教授', 'Professor'],
  ['Academic', 'Dr', '博士', '博士', 'academic doctorate'],
  ['Academic', 'Associate Prof', '副教授', '副教授'],
  ['Academic', 'Assistant Prof', '助理教授', '助理教授'],
  ['Academic', 'Principal', '校長', '校长'],
  ['Health', 'Dr', '醫生', '医生', 'physician'],
  ['Health', 'Dr', '牙醫', '牙医', 'dentist'],
  ['Health', 'Dr', '獸醫', '兽医', 'veterinarian'],
  ['Health', 'Chinese Medicine Practitioner', '中醫師', '中医师'],
  ['Health', 'Nurse', '護士', '护士'],
  ['Health', 'Pharmacist', '藥劑師', '药剂师'],
  ['Professional', 'Ir', '工程師', '工程师', 'engineer'],
  ['Professional', 'Sr', '測量師', '测量师', 'surveyor'],
  ['Professional', 'Architect', '建築師', '建筑师'],
  ['Professional', 'Solicitor', '律師', '律师'],
  ['Professional', 'Barrister', '大律師', '大律师'],
  ['Professional', 'Captain', '船長', '船长', 'ship'],
  ['Professional', 'Captain', '機長', '机长', 'aircraft'],
  ['Civic', 'The Hon', '議員', '议员', 'Legislative Council member'],
  ['Civic', 'Councillor', '議員', '议员', 'district councillor'],
  ['Civic', 'Chairperson', '主席', '主席'],
  ['Civic', 'Ambassador', '大使', '大使'],
  ['Civic', 'Consul General', '總領事', '总领事'],
  ['Judicial', 'Chief Justice', '首席法官', '首席法官'],
  ['Judicial', 'Mr Justice', '法官', '法官'],
  ['Judicial', 'Madam Justice', '法官', '法官'],
  ['Judicial', 'Judge', '法官', '法官'],
  ['Judicial', 'Magistrate', '裁判官', '裁判官'],
  ['Religious', 'Rev', '牧師', '牧师', 'Protestant minister'],
  ['Religious', 'Fr', '神父', '神父', 'priest'],
  ['Religious', 'Sister', '修女', '修女'],
  ['Religious', 'Bishop', '主教', '主教'],
  ['Religious', 'Archbishop', '總主教', '总主教', 'Catholic'],
  ['Religious', 'Venerable', '法師', '法师', 'Buddhist'],
  ['Religious', 'Imam', '伊瑪目', '伊玛目'],
  ['Religious', 'Rabbi', '拉比', '拉比'],
]
export const honorifics = catalogue.map(
  ([group, en, traditional, simplified, meaning]) => ({
    id: group + '-' + en + '-' + traditional,
    group,
    en,
    'zh-hant': traditional,
    'zh-hans': simplified,
    label: en === 'Prof' || !meaning ? en : en + ' (' + meaning + ')',
    meaning,
  }),
)

/** Match explicit localized titles only. An unqualified Dr carries no profession.
 * @param title Existing localized values. @returns Preset ID or legacy option.
 */
export function selectedHonorific(title: Text): string {
  return (
    honorifics.find(
      item =>
        item.en === title.en &&
        item['zh-hant'] === title['zh-hant'] &&
        item['zh-hans'] === title['zh-hans'],
    )?.id ?? (title.en || title['zh-hant'] || title['zh-hans'] ? 'legacy' : '')
  )
}

/** Filter by English title, meaning, group or either Chinese spelling.
 * @param query Search phrase. @returns Matching options in catalogue order.
 */
export function findHonorifics(query: string): typeof honorifics {
  const tokens = query.toLowerCase().replaceAll('.', '').trim().split(/\s+/)
  return honorifics.filter(item => {
    const text = Object.values(item).join(' ').toLowerCase()
    return tokens.every(token => text.includes(token))
  })
}

/** Format a credit without changing raw names or treating an English fallback as Chinese.
 * @param credit Resolved name and honorific maps. @param locale Display language.
 * @returns Localized display name, retaining explicit hides and existing prefixes.
 */
export function creditName(
  credit: { name: Text; title: Text },
  locale: string,
): string {
  const requested = contentStorageTag(locale)
  const tag = credit.name[requested] !== undefined ? requested : 'en'
  const name = credit.name[tag]?.trim() ?? ''
  const title = credit.title[tag]?.trim()
  if (!name || !title) return name
  if (title.includes('{name}')) return title.replace('{name}', () => name)
  if (tag.startsWith('zh')) {
    if (
      honorifics.some(
        item => name.endsWith(item['zh-hant']) || name.endsWith(item['zh-hans']),
      ) ||
      name.endsWith(title)
    )
      return name
    return name + title
  }
  // Honours and qualifications belong after the name, even in legacy free text.
  if (
    /^(?:JP|SC|GBM|GBS|SBS|BBS|MH|PhD|MD|OBE|MBE|CBE)(?:,\s*(?:JP|SC|GBM|GBS|SBS|BBS|MH|PhD|MD|OBE|MBE|CBE))*$/i.test(
      title,
    )
  )
    return name.toLowerCase().endsWith(' ' + title.toLowerCase())
      ? name
      : name + ', ' + title
  const plain = name.toLowerCase().replaceAll('.', '')
  if (
    plain.startsWith(title.toLowerCase().replaceAll('.', '') + ' ') ||
    /^(?:doctor|professor)\s/.test(plain) ||
    honorifics.some(item => plain.startsWith(item.en.toLowerCase() + ' '))
  )
    return name
  return title + ' ' + name
}
