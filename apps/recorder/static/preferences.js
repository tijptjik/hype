// Apply the saved palette before the app stylesheet or first frame can paint.
try {
  const saved = JSON.parse(localStorage.getItem('hype-recorder-preferences') || '{}')
  document.documentElement.dataset.theme =
    saved.theme === 'breadline-light' ? 'breadline-light' : 'hype-dark'
  document.documentElement.lang =
    saved.language === 'zh-Hant' || saved.language === 'zh-Hans' ? saved.language : 'en'
} catch {
  document.documentElement.lang = 'en'
  document.documentElement.dataset.theme = 'hype-dark'
}
