// SITE
export const languages = {
  en: 'English',
  'zh-hant': '繁體中文',
  'zh-hans': '简体中文',
} as const
export type Language = keyof typeof languages

/** Accept only supported content storage tags.
 * @param raw Requested language
 * @returns Supported storage tag with English fallback
 */
export function language(raw: string | null): Language {
  const tag = raw?.toLowerCase()
  return tag === 'zh-hant' || tag === 'zh-hans' ? tag : 'en'
}

const translations = {
  'Translated by': ['譯者', '译者'],
  'Event directory': ['活動目錄', '活动目录'],
  'No public events': ['暫無公開活動', '暂无公开活动'],
  'View programme': ['查看節目', '查看节目'],
  Preferences: ['偏好設定', '偏好设置'],
  Events: ['活動', '活动'],
  Programme: ['節目', '节目'],
  Archive: ['歷屆回顧', '历届回顾'],
  'Dark mode': ['深色模式', '深色模式'],
  Language: ['語言', '语言'],
  Edition: ['年份', '年份'],
  'Free admission': ['免費入場', '免费入场'],
  'Admission · Not specified': ['入場安排未公布', '入场安排未公布'],
  'Full programme': ['完整節目', '完整节目'],
  'Cover of': ['書封', '书封'],
  By: ['作者', '作者'],
  Published: ['出版日期', '出版日期'],
  'Hosted by': ['主辦單位', '主办单位'],
  Awards: ['獎項', '奖项'],
  'About the author': ['作者簡介', '作者简介'],
  'Portrait of': ['肖像', '肖像'],
  'Professional profile': ['專業簡介', '专业简介'],
  'Read by': ['朗讀者', '朗读者'],
  'Performed by': ['演出者', '演出者'],
  'Edition sources': ['版本資料來源', '版本资料来源'],
  Venue: ['場地', '场地'],
  'Venue to be confirmed': ['場地待定', '场地待定'],
  'Open on Hype': ['在 Hype 查看', '在 Hype 查看'],
  'Reading times': ['朗讀時間', '朗读时间'],
  Times: ['時間', '时间'],
  'Explore books': ['瀏覽書目', '浏览书目'],
  'Explore programme': ['瀏覽節目', '浏览节目'],
  'Participating countries': ['參與國家', '参与国家'],
  Books: ['書目', '书目'],
  'Filter by time': ['按時間篩選', '按时间筛选'],
  All: ['全部', '全部'],
  'Copy listing': ['複製節目資料', '复制节目资料'],
  'Copy permanent link': ['複製永久連結', '复制永久链接'],
  Permalink: ['永久連結', '永久链接'],
  Copied: ['已複製', '已复制'],
  'Copy this text': ['請複製此文字', '请复制此文字'],
} as const

/** Build a request-local translator without global locale state.
 * @param locale Validated preference
 * @returns Interface label resolver
 */
export function labels(locale: Language): (key: keyof typeof translations) => string {
  return key =>
    locale === 'en' ? key : translations[key][locale === 'zh-hant' ? 0 : 1]
}
