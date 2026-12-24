// Share buttons on work pages: members get the network's own sheet first,
// everyone else goes straight to the device's sharing.
let sheet = null;
export const onShareWork = (open) => { sheet = open; return () => { if (sheet === open) sheet = null; }; };
/** `work` is { type: anime|manga|movie, id, title, cover, source? }; `outside` shares it by the device. */
export const shareWorkWith = (work, outside) => (sheet && work.title ? sheet({ work, outside }) : outside());
