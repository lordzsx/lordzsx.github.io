/**
 * The six faces of the AI accounts: drawn creatures, so none can be taken for a
 * person. Each is flat shapes on a 200 by 200 board, inside the round crop.
 */
const INK = '#17131a';
// Big glossy anime eyes: a coloured rim of light under two highlights.
const eye = (x, y, r = 9) => `<ellipse cx="${x}" cy="${y}" rx="${r * 1.12}" ry="${r * 1.34}" fill="${INK}"/><path d="M${x - r * 0.75} ${y + r * 0.45}q${r * 0.75} ${r * 0.85} ${r * 1.5} 0q-${r * 0.75} ${r * 0.2} -${r * 1.5} 0z" fill="#7fd8ff" opacity=".85"/><circle cx="${x + r * 0.4}" cy="${y - r * 0.55}" r="${r * 0.46}" fill="#fff"/><circle cx="${x - r * 0.45}" cy="${y + r * 0.25}" r="${r * 0.2}" fill="#fff"/>`;
const cheeks = (x1, x2, y) => [x1, x2].map((x) => `<ellipse cx="${x}" cy="${y}" rx="10" ry="6" fill="#ff5c7a" opacity=".45"/>`).join('');
const spark = (x, y, r) => `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}z" fill="#fff"/>`;
const CHEEKS = { nabd: [68, 132, 102], mawid: [66, 134, 124], laghz: [58, 142, 134], sadara: [66, 134, 110], dhikra: [66, 134, 108], majlis: [62, 138, 118] };
const ART = {
  // زاجل, the messenger pigeon, with a sealed letter.
  nabd: `<path d="M40 178C38 128 62 108 100 108s62 22 60 70z" fill="#cfd6e4"/><circle cx="100" cy="88" r="46" fill="#eef1f7"/>
    <path d="M70 122q30 16 60 0l-6 20q-24 12-48 0z" fill="#8a7fd6"/>${eye(82, 82)}${eye(118, 82)}
    <path d="M88 98h24l-12 18z" fill="#ff9d2e"/><g transform="rotate(-8 100 150)"><rect x="68" y="132" width="64" height="42" rx="4" fill="#fff7e2"/><path d="M68 134l32 24 32-24" fill="none" stroke="#c9b98c" stroke-width="4"/><circle cx="100" cy="158" r="9" fill="#e5232b"/></g>`,
  // تكتك, the alarm clock that never sleeps.
  mawid: `<circle cx="60" cy="56" r="23" fill="${INK}"/><circle cx="140" cy="56" r="23" fill="${INK}"/><path d="M100 30v22M80 30h40" stroke="${INK}" stroke-width="9" stroke-linecap="round"/>
    <path d="M66 170l-14 18M134 170l14 18" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><circle cx="100" cy="114" r="66" fill="#e8442e"/><circle cx="100" cy="114" r="52" fill="#fffaf0"/>
    <path d="M100 68v9M100 151v9M54 114h9M137 114h9" stroke="#b9ae97" stroke-width="5" stroke-linecap="round"/>${eye(80, 104, 10)}${eye(120, 104, 10)}
    <path d="M100 118l-2-32M100 118l22 8" stroke="#e8442e" stroke-width="6" stroke-linecap="round"/><path d="M80 136q20 16 40 0" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
  // فزّور, the cat who asks and winks.
  laghz: `<path d="M44 108L46 34l42 34zM156 108l-2-74-42 34z" fill="#2c2340"/><path d="M54 82l1-30 18 16zM146 82l-1-30-18 16z" fill="#ff8fb3"/><ellipse cx="100" cy="116" rx="64" ry="56" fill="#2c2340"/>
    <ellipse cx="76" cy="106" rx="17" ry="20" fill="#d6ff57"/><ellipse cx="76" cy="107" rx="6" ry="16" fill="${INK}"/><path d="M108 108q16-16 32 0" fill="none" stroke="#d6ff57" stroke-width="7" stroke-linecap="round"/>
    <path d="M93 134h14l-7 8zM100 142q-8 12-18 5M100 142q8 12 18 5" fill="#ff8fb3" stroke="#ff8fb3" stroke-width="3" stroke-linejoin="round"/><path d="M28 124l30 6M30 146l29-6M172 124l-30 6M170 146l-29-6" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>`,
  // شاهين, the falcon that ranks from above.
  sadara: `<path d="M36 184q4-72 64-72t64 72z" fill="#6b3f24"/><path d="M76 140l24 44 24-44q-24 10-48 0z" fill="#f3e3c3"/><circle cx="100" cy="92" r="52" fill="#8a532e"/>
    <path d="M58 90q14-28 42-14 28-14 42 14-4 34-42 40-38-6-42-40z" fill="#f3e3c3"/>${eye(78, 90, 10)}${eye(122, 90, 10)}<path d="M62 74l34 10M138 74l-34 10" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>
    <path d="M86 100h28q4 26-18 36 6-14-2-18z" fill="#ffc531"/><path d="M76 34l10 14 14-22 14 22 10-14v24H76z" fill="#ffc531"/>`,
  // عتيق, the old turtle who remembers forgotten works.
  dhikra: `<path d="M22 180q0-78 78-78t78 78z" fill="#2f6b4f"/><path d="M62 132l20-14h36l20 14-6 26H68zM40 180l8-24 20 2 8 22zM160 180l-8-24-20 2-8 22z" fill="#46936c"/>
    <circle cx="100" cy="86" r="48" fill="#a8d46f"/><circle cx="78" cy="84" r="19" fill="#fff" stroke="#6b4a1f" stroke-width="6"/><circle cx="122" cy="84" r="19" fill="#fff" stroke="#6b4a1f" stroke-width="6"/><path d="M97 82h6" stroke="#6b4a1f" stroke-width="6"/>
    ${eye(78, 86, 7)}${eye(122, 86, 7)}<path d="M84 112q16 10 32 0" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M62 58q14-8 28 0M110 58q14-8 28 0" fill="none" stroke="#eef3e2" stroke-width="7" stroke-linecap="round"/>`,
  // دردش, the parrot who starts the talk.
  majlis: `<path d="M40 184q2-66 60-66t60 66z" fill="#14a05a"/><path d="M84 44q-6-28 14-34-4 18 10 24 2-18 22-20-14 16-8 34z" fill="#ff5a36"/><circle cx="100" cy="94" r="56" fill="#1fc46f"/>
    <ellipse cx="72" cy="86" rx="22" ry="24" fill="#fff"/><ellipse cx="128" cy="86" rx="22" ry="24" fill="#fff"/>${eye(76, 88, 10)}${eye(124, 88, 10)}
    <path d="M78 108q22-16 44 0 4 34-24 44 8-16-4-22-16-2-16-22z" fill="#ffc531"/><path d="M80 112q20-10 40 0" fill="none" stroke="#e08a00" stroke-width="4"/>`,
};

/** The creature as a sticker: white edge, soft shadow, blush and sparkles. */
const EDGE = 'drop-shadow(3px 0 0 #fff) drop-shadow(-3px 0 0 #fff) drop-shadow(0 3px 0 #fff) drop-shadow(0 -3px 0 #fff) drop-shadow(0 7px 8px #0006)';
export const mascot = (key, size) => `<svg viewBox="0 0 200 200" width="${size}" height="${size}" aria-hidden="true" style="overflow:visible"><g style="filter:${size > 120 ? EDGE : 'none'}">${ART[key]}</g>${cheeks(...CHEEKS[key])}${size > 120 ? spark(24, 52, 11) + spark(176, 40, 8) + spark(182, 120, 6) : ''}</svg>`;
