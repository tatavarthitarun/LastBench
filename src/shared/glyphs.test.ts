import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { cmapCodepoints, cmapTable, usedCodepoints } from './glyphs.ts';

const ROOT = path.resolve(import.meta.dirname, '../..');
const brotli = (b: Uint8Array) => new Uint8Array(zlib.brotliDecompressSync(b));
const cps = (file: string) =>
  cmapCodepoints(cmapTable(new Uint8Array(fs.readFileSync(path.join(ROOT, file))), brotli));

/** Same list as tools/subset-fonts.ts: every source file whose strings can be shown. */
function sourceTexts(): string[] {
  const dir = path.join(ROOT, 'src');
  return fs
    .readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(ts|html|css)$/.test(f) && !f.endsWith('.test.ts'))
    .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'));
}

const used = usedCodepoints(sourceTexts());
const show = (s: number[]) => s.map((c) => `${String.fromCodePoint(c)} U+${c.toString(16)}`).join(', ');

for (const name of ['Caveat', 'CrimsonPro']) {
  await test(`${name}.woff2 has every character the game uses that ${name} has`, () => {
    const full = cps(`tools/fonts/${name}.ttf`);
    const cut = cps(`public/fonts/${name}.woff2`);
    assert.ok(cut.size > 90, 'subset cmap read');
    const missing = [...used].filter((c) => full.has(c) && !cut.has(c));
    assert.deepEqual(missing, [], `missing ${show(missing)}: run npm run fonts`);
  });
}

await test('classroom and UI symbols are in the kept set', () => {
  for (const ch of '×÷₹$£€…—–“”‘’①②③·')
    assert.ok(used.has(ch.codePointAt(0) ?? 0), ch);
});

await test('the stylesheets point at fonts that exist', () => {
  for (const css of ['src/client/splash.css', 'src/client/game.html']) {
    const text = fs.readFileSync(path.join(ROOT, css), 'utf8');
    const urls = [...text.matchAll(/\/fonts\/([\w-]+\.woff2)/g)].map((m) => m[1] ?? '');
    assert.ok(urls.length > 0, `${css} names a font`);
    for (const u of urls) assert.ok(fs.existsSync(path.join(ROOT, 'public/fonts', u)), u);
  }
});
