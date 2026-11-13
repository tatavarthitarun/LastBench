/**
 * Which characters the game can draw, and which ones a font file actually holds. Used by
 * tools/subset-fonts.ts (to cut the bundled fonts down to what we use) and by its test
 * (to prove the cut fonts still cover every character in the source). Pure: no file or
 * network access here, the caller passes bytes in.
 */

/** Always kept, even if no source file uses them today: digits, money, maths, quotes. */
export const EXTRA_CHARS =
  '×÷±−–—…·•°²³½¼¾√π≤≥≠≈∠△□○→←↑↓✓✗★☆' +
  '₹$£€¥₦₩¢%‰' +
  '“”‘’«»„‚‹›' +
  '①②③④⑤⑥⑦⑧⑨⑩' +
  'àáâäãåæçèéêëìíîïñòóôöõøœùúûüýÿßÀÁÂÄÃÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÖÕØŒÙÚÛÜÝ' +
  '¡¿§¶©®™';

/**
 * Code points worth keeping for `texts`: printable ASCII (usernames, numbers), the extras
 * above, and every non-control character in the texts. Characters a font does not have
 * (Japanese, emoji) are simply dropped by the subsetter and fall back to system fonts.
 */
export function usedCodepoints(texts: readonly string[]): Set<number> {
  const out = new Set<number>();
  for (let c = 0x20; c <= 0x7e; c++) out.add(c);
  for (const t of [EXTRA_CHARS, ...texts])
    for (const ch of t) {
      const cp = ch.codePointAt(0) ?? 0;
      if (cp >= 0x20 && !(cp >= 0x7f && cp < 0xa0)) out.add(cp);
    }
  return out;
}

const u16 = (b: Uint8Array, o: number) => ((b[o] ?? 0) << 8) | (b[o + 1] ?? 0);
const u32 = (b: Uint8Array, o: number) => (u16(b, o) * 0x10000 + u16(b, o + 2)) >>> 0;
const i16 = (b: Uint8Array, o: number) => (u16(b, o) << 16) >> 16;
const tag = (b: Uint8Array, o: number) =>
  String.fromCharCode(b[o] ?? 0, b[o + 1] ?? 0, b[o + 2] ?? 0, b[o + 3] ?? 0);

/** The raw `cmap` table of a TrueType/OpenType (sfnt) or WOFF2 file. */
export function cmapTable(
  font: Uint8Array,
  brotliDecompress: (b: Uint8Array) => Uint8Array
): Uint8Array {
  const sig = tag(font, 0);
  if (sig === 'wOF2') return woff2Cmap(font, brotliDecompress);
  const n = u16(font, 4);
  for (let i = 0; i < n; i++) {
    const r = 12 + i * 16;
    if (tag(font, r) === 'cmap') {
      const off = u32(font, r + 8);
      return font.subarray(off, off + u32(font, r + 12));
    }
  }
  throw new Error('no cmap table');
}

function woff2Cmap(font: Uint8Array, brotli: (b: Uint8Array) => Uint8Array): Uint8Array {
  const numTables = u16(font, 12);
  const compressedSize = u32(font, 20);
  let p = 48;
  const base128 = () => {
    let v = 0;
    for (let i = 0; i < 5; i++) {
      const byte = font[p++] ?? 0;
      v = v * 128 + (byte & 0x7f);
      if (!(byte & 0x80)) return v;
    }
    throw new Error('bad UIntBase128');
  };
  const tables: { idx: number; len: number }[] = [];
  for (let i = 0; i < numTables; i++) {
    const flags = font[p++] ?? 0;
    const idx = flags & 0x3f;
    if (idx === 0x3f) p += 4; // explicit tag (never cmap: cmap is known tag 0)
    const transform = (flags >> 6) & 3;
    const orig = base128();
    // glyf (10) and loca (11) are transformed unless version 3; others when version != 0
    const transformed = idx === 10 || idx === 11 ? transform !== 3 : transform !== 0;
    tables.push({ idx, len: transformed ? base128() : orig });
  }
  const data = brotli(font.subarray(p, p + compressedSize));
  let off = 0;
  for (const t of tables) {
    if (t.idx === 0) return data.subarray(off, off + t.len);
    off += t.len;
  }
  throw new Error('no cmap table');
}

/** Every code point the font maps to a real glyph (cmap formats 4 and 12). */
export function cmapCodepoints(cmap: Uint8Array): Set<number> {
  const out = new Set<number>();
  const n = u16(cmap, 2);
  for (let i = 0; i < n; i++) {
    const st = cmap.subarray(u32(cmap, 4 + i * 8 + 4));
    const format = u16(st, 0);
    if (format === 4) {
      const seg = u16(st, 6) / 2;
      const ends = 14;
      const starts = ends + seg * 2 + 2;
      const deltas = starts + seg * 2;
      const ranges = deltas + seg * 2;
      for (let s = 0; s < seg; s++) {
        const end = u16(st, ends + s * 2);
        const start = u16(st, starts + s * 2);
        const delta = i16(st, deltas + s * 2);
        const ro = u16(st, ranges + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let g: number;
          if (ro === 0) g = (c + delta) & 0xffff;
          else {
            const at = ranges + s * 2 + ro + (c - start) * 2;
            g = u16(st, at);
            if (g !== 0) g = (g + delta) & 0xffff;
          }
          if (g !== 0) out.add(c);
        }
      }
    } else if (format === 12) {
      const groups = u32(st, 12);
      for (let g = 0; g < groups; g++) {
        const o = 16 + g * 12;
        const start = u32(st, o);
        const end = u32(st, o + 4);
        const first = u32(st, o + 8);
        for (let c = start; c <= end; c++) if (first + (c - start) !== 0) out.add(c);
      }
    }
  }
  return out;
}
