/* One backup file for the stickers and GIFs kept on this device. */
const LISTS = ['zord-gifs', 'zord-gif-packs', 'zord-packs'];
const store = (name, key, mode, work) => new Promise((ok, no) => {
  const open = indexedDB.open(name, 1);
  open.onupgradeneeded = () => open.result.createObjectStore(key, key === 's' ? { keyPath: 'id' } : undefined);
  open.onerror = () => no(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction(key, mode); const out = work(tx.objectStore(key));
    tx.oncomplete = () => { open.result.close(); ok(out); }; tx.onerror = () => { open.result.close(); no(tx.error); };
  };
});
const toText = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
const toBlob = async (text) => { if (!String(text).startsWith('data:image/')) throw new Error('bad_backup'); return (await fetch(text)).blob(); };
const list = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };

export async function exportLibrary() {
  const stickers = await store('zord-stickers', 's', 'readonly', (s) => s.getAll());
  const keys = await store('zord-gifs', 'g', 'readonly', (s) => s.getAllKeys());
  const blobs = await store('zord-gifs', 'g', 'readonly', (s) => s.getAll());
  const data = {
    zord: 'library', lists: Object.fromEntries(LISTS.map((k) => [k, list(k)])),
    stickers: await Promise.all(stickers.result.map(async (r) => ({ ...r, blob: await toText(r.blob) }))),
    gifs: await Promise.all(keys.result.map(async (id, i) => [id, await toText(blobs.result[i])])),
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: 'my-zord-stickers-gifs.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Adds what the file holds to what is here; nothing already kept is removed. */
export async function importLibrary(file) {
  const data = JSON.parse(await file.text());
  if (data?.zord !== 'library') throw new Error('bad_backup');
  for (const r of data.stickers || []) { const blob = await toBlob(r.blob); await store('zord-stickers', 's', 'readwrite', (s) => s.put({ ...r, blob })); }
  for (const [id, text] of data.gifs || []) { const blob = await toBlob(text); await store('zord-gifs', 'g', 'readwrite', (s) => s.put(blob, id)); }
  const join = (a = [], b = []) => [...a, ...b.filter((x) => !a.some((y) => y.id === x.id))];
  for (const key of LISTS) {
    const here = list(key); const there = data.lists?.[key];
    if (!there) continue;
    localStorage.setItem(key, JSON.stringify(key === 'zord-gifs' ? { recent: join(here?.recent, there.recent), saved: join(here?.saved, there.saved) } : join(here || [], there)));
  }
}
