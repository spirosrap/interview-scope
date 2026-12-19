export const greek = typeof document !== 'undefined' && localStorage.getItem('scope-ui') !== 'en'
export const tr = (en: string, el: string) => (greek ? el : en)
export const ui = tr('en', 'el')
if (typeof document !== 'undefined') {
  document.documentElement.lang = ui
  document.title = tr('Interview Scope · Video review', 'Interview Scope · Ανάλυση βίντεο')
}
