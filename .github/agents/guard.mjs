// What the repair team may change, and what it may publish without an admin.
// Deterministic on purpose: no model takes part in these decisions.

const EDITABLE = [/^src\/.+\.(jsx?|mjs|css|json|sql|svg)$/, /^index\.source\.html$/, /^sw\.js$/, /^manifest\.json$/, /^tailwind\.config\.js$/];

// The team's own controls and the sign-in path. Never touched automatically;
// an admin's change to them always waits for the publish button.
const SENSITIVE = [
  /^src\/api\//, /^src\/lib\/(AuthContext|accountsStore|accountScope|auditLog|adminPermissions|adminAccess|errorMonitor|siteAgents|siteAgentsPolicy|repairAgents|teamWorkspace|safeStorage)\b/,
  /^src\/pages\/(Login|Register|ForgotPassword|ResetPassword|Admin)\.jsx$/,
  /^src\/components\/(admin|repair|accounts|diagnostics)\//,
  /^src\/components\/(ProtectedRoute|AuthLayout|CaptchaField|ChangePassword|MultiAccountSwitcher|PinLock|ForceUpdate)\.jsx$/,
  /^index\.source\.html$/, /^sw\.js$/, /^manifest\.json$/, /^tailwind\.config\.js$/,
];

// New code of this kind is held for an admin even when they asked for it.
const RISKY = [
  [/\beval\s*\(|\bnew\s+Function\b|\bFunction\s*\(/, 'dynamic_code'],
  [/dangerouslySetInnerHTML|innerHTML|outerHTML|insertAdjacentHTML|document\.write|createContextualFragment/, 'raw_html'],
  [/document\.cookie|auth-token|access_token|refresh_token|getSession|supabase\.auth/, 'session_access'],
  [/sendBeacon|new\s+WebSocket|EventSource|RTCPeerConnection|importScripts/, 'data_channel'],
  [/createElement\(\s*['"`](script|iframe|object|embed)|<\s*(script|iframe|object|embed)\b/i, 'embedded_code'],
  [/\\u\{?[0-9a-f]{2,6}.*\\u\{?[0-9a-f]{2,6}.*\\u|\\x[0-9a-f]{2}.*\\x[0-9a-f]{2}|fromCharCode|\batob\s*\(/i, 'hidden_text'],
  [/[\u200b-\u200d\u202a-\u202e\u2060-\u2069]/, 'invisible_characters'],
  [/[A-Za-z0-9+/=_-]{160,}/, 'long_blob'],
];
// Extra limits when the request came from a user's error report.
const RISKY_STRICT = [
  [/https?:|\/\/[a-z0-9-]+\.[a-z]{2,}/i, 'address'],
  [/\bfetch\s*\(|XMLHttpRequest|axios|import\s*\(/, 'network_call'],
  [/window\.open|location\s*(\.\w+)?\s*=|location\.(assign|replace)/, 'redirect'],
  [/postMessage|localStorage|sessionStorage|indexedDB/, 'storage_or_messages'],
];
const LIMITS = { strict: { files: 4, lines: 120 }, normal: { files: 25, lines: 2000 } };

export function editable(path) {
  return typeof path === 'string' && path.length < 200
    && !path.split('/').some((part) => part === '' || part === '.' || part === '..')
    && EDITABLE.some((re) => re.test(path));
}

export const isSensitive = (path) => SENSITIVE.some((re) => re.test(path));

const hosts = (text) => new Set([...text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1].toLowerCase()));

/** Split a git diff into files with their added and removed lines. */
export function parseDiff(diff) {
  const files = [];
  let file = null;
  let inHunk = false;
  for (const line of String(diff).split('\n')) {
    if (line.startsWith('diff --git ')) {
      const m = line.match(/^diff --git a\/(.+) b\/(.+)$/);
      file = { path: m ? m[2] : '', from: m ? m[1] : '', added: [], removed: [], deleted: false, special: !m };
      files.push(file);
      inHunk = false;
    } else if (!file) continue;
    else if (line.startsWith('@@')) inHunk = true;
    else if (!inHunk) {
      if (line.startsWith('deleted file')) file.deleted = true;
      // Symlinks, submodules, renames, mode changes and binary data.
      if (/^(new file mode|new mode|deleted file mode) (?!100644)/.test(line) || /^(rename|copy|similarity|Binary|GIT binary)/.test(line)) file.special = true;
    } else if (line.startsWith('+')) file.added.push(line.slice(1));
    else if (line.startsWith('-')) file.removed.push(line.slice(1));
  }
  return files;
}

/**
 * errors: the patch must not be used at all.
 * flags:  the patch may only go live after an admin presses publish.
 */
export function inspect(diff, { strict = false, knownHosts = new Set() } = {}) {
  const files = parseDiff(diff);
  const errors = [];
  const flags = new Set();
  if (!files.length) errors.push('empty_patch');
  let lines = 0;
  for (const f of files) {
    if (f.special || f.path !== f.from) errors.push(`unsupported_change:${f.path}`);
    if (!editable(f.path)) errors.push(`outside_site_files:${f.path}`);
    if (isSensitive(f.path)) flags.add('sensitive_file');
    if (f.deleted) flags.add('file_deleted');
    if (/\.test\.js$/.test(f.path) && f.removed.length) flags.add('test_changed');
    lines += f.added.length + f.removed.length;
    for (const line of f.added) {
      for (const [re, name] of RISKY) if (re.test(line)) flags.add(name);
      if (strict) for (const [re, name] of RISKY_STRICT) if (re.test(line)) flags.add(name);
    }
    for (const host of hosts(f.added.join('\n'))) if (!knownHosts.has(host)) flags.add('new_address');
  }
  const limit = strict ? LIMITS.strict : LIMITS.normal;
  if (files.length > limit.files || lines > limit.lines) flags.add('large_change');
  return { errors, flags: [...flags], lines, files: files.map((f) => ({ path: f.path, added: f.added.length, removed: f.removed.length })) };
}

export { hosts };
