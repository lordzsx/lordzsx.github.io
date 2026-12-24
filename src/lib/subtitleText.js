// Subtitle files come in whatever encoding their maker used. Many Arabic ones
// are Windows-1256, many Japanese ones Shift-JIS: read as UTF-8 they turn into
// question marks. This picks the encoding from the bytes themselves.

const decode = (name, bytes, fatal = false) => new TextDecoder(name, { fatal }).decode(bytes);
const count = (text, re) => (text.match(re) || []).length;

/** The text of a subtitle file, whatever its encoding. */
export function decodeSubtitle(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return decode('utf-16le', bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return decode('utf-16be', bytes);

  // UTF-16 without its mark: every second byte of the digits and spaces is zero.
  const head = bytes.subarray(0, 400);
  const zeros = [0, 0];
  head.forEach((b, i) => { if (b === 0) zeros[i % 2] += 1; });
  if (zeros[1] > head.length / 8 && zeros[1] > zeros[0] * 4) return decode('utf-16le', bytes);
  if (zeros[0] > head.length / 8 && zeros[0] > zeros[1] * 4) return decode('utf-16be', bytes);

  // A few damaged characters do not make a file anything other than UTF-8.
  const utf8 = decode('utf-8', bytes);
  const broken = count(utf8, /\uFFFD/g);
  if (!broken || broken * 20 < count(utf8, /[^\p{ASCII}\uFFFD]/gu)) return utf8;

  try {
    const japanese = decode('shift_jis', bytes, true);
    const kana = count(japanese, /[\u3041-\u30ff]/g);
    if (kana > 5 && kana * 5 > count(japanese, /[^\p{ASCII}]/gu)) return japanese;
  } catch { /* not Shift-JIS */ }
  // Windows-1256 also holds the French and most western accents in place.
  return decode('windows-1256', bytes);
}

/** Reads a File, a Blob or a fetch Response. */
export const readSubtitle = async (source) => decodeSubtitle(await source.arrayBuffer());
