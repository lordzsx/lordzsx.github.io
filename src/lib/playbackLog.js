const KEY = 'zord_playback_failures';
const MAX = 50;

/** Keep a small, inspectable trail of playback failures for diagnostics. */
export function logPlaybackFailure({ malId, episode, source, error, code = 'playback_error' }) {
  const entry = {
    at: new Date().toISOString(),
    malId: malId ? String(malId) : '',
    episode: episode ?? null,
    source: source || '',
    code,
    error: String(error || '').slice(0, 300),
  };
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    localStorage.setItem(KEY, JSON.stringify([entry, ...(Array.isArray(list) ? list : [])].slice(0, MAX)));
  } catch { /* diagnostics must never break playback */ }
  try { console.warn('[zord-playback]', entry); } catch { /* ignore */ }
  return entry;
}
