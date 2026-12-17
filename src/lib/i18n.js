// App display language ('ar' | 'en'), set from Settings and stored on this
// device. Default is Arabic.
export function appLang() {
  try { return localStorage.getItem('zord_lang') || 'ar'; } catch { return 'ar'; }
}
