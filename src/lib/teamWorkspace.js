// Files, skills, connectors and inspections of the agent team.
import { supabase } from '@/api/base44Client';

const BUCKET = 'agent-files';
const EXTENSIONS = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', pdf: 'application/pdf',
  txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', log: 'text/plain',
};
const CODE = /\.(jsx?|tsx?|css|html|svg|ya?ml|sql)$/i;
export const MAX_FILES = 5;
const MAX_BYTES = 8 * 1024 * 1024;
export const ACCEPT = 'image/*,.pdf,.txt,.md,.csv,.json,.log,.js,.jsx,.ts,.tsx,.css,.html,.svg,.yml,.yaml,.sql';

/** What a chosen file will be sent as, or '' when the team cannot read it. */
export function fileType(name, type = '') {
  const ext = String(name).toLowerCase().split('.').pop();
  if (EXTENSIONS[ext]) return EXTENSIONS[ext];
  if (CODE.test(name)) return 'text/plain'; // code is read as text and never opened as a page
  return type.startsWith('image/') ? 'image/jpeg' : '';
}

/** Photos are far larger than anyone needs to see them: 1800px is plenty. */
async function shrink(file, type) {
  if (!type.startsWith('image/')) return { body: file, type };
  if (file.size < 900_000 && file.type === type) return { body: file, type };
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const paint = canvas.getContext('2d');
  paint.fillStyle = '#fff';
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close?.();
  const body = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', 0.88); });
  if (!body) throw new Error('image');
  return { body, type: 'image/jpeg' };
}

/** Puts one file in the admin's private folder. Throws 'type', 'size' or 'upload'. */
export async function uploadFile(file) {
  const type = fileType(file.name, file.type);
  if (!type) throw new Error('type');
  const ready = await shrink(file, type).catch(() => { throw new Error('type'); });
  if (ready.body.size > MAX_BYTES) throw new Error('size');
  const { data } = await supabase.auth.getSession();
  const ext = Object.keys(EXTENSIONS).find((k) => EXTENSIONS[k] === ready.type);
  const path = `${data.session?.user?.id}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, ready.body, { contentType: ready.type });
  if (error) throw new Error('upload');
  return { path, name: file.name.slice(0, 100), type: ready.type };
}

const links = new Map();
/** Links to private files work for an hour, so they are kept for a little less. */
export async function fileLink(path) {
  const known = links.get(path);
  if (known && known.until > Date.now()) return known.url;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error) throw error;
  links.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60_000 });
  return data.signedUrl;
}

const all = async (query) => { const { data, error } = await query; if (error) throw error; return data; };
export const loadSkills = () => all(supabase.from('agent_skills').select('*').order('enabled', { ascending: false }).order('title'));
export const loadConnectors = () => all(supabase.from('agent_connectors').select('*').order('name'));
