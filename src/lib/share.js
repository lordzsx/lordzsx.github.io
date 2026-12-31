// Share buttons on work pages: members of the chat may send a title to a
// friend first, everyone else goes straight to the device's sharing.
let sheet = null;
export const onShareWork = (open) => { sheet = open; return () => { if (sheet === open) sheet = null; }; };
/** `work` is { type: anime|manga|movie, id, title, cover, source? }; `otherwise` shares it by the device. */
export const shareWorkWith = (work, otherwise) => (sheet && work?.title ? sheet({ work, outside: otherwise }) : otherwise?.(work));
