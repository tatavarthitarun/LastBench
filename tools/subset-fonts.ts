/**
 * Cut the bundled fonts down to the characters the game uses and save them as WOFF2.
 *
 *   PYFTSUBSET=/path/to/pyftsubset npm run fonts
 *
 * Needs fonttools with brotli (`pip install fonttools brotli`, any venv). Full fonts live in
 * tools/fonts/ (not shipped); the cut ones go to public/fonts/. Run it again after adding
 * text with new characters; `npm run test:unit` fails until you do (src/shared/glyphs.test.ts).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { usedCodepoints } from '../src/shared/glyphs.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
export const FONTS = ['Caveat', 'CrimsonPro'] as const;

/** Text of every source file whose strings can reach the screen. */
export function sourceTexts(root = ROOT): string[] {
  const dir = path.join(root, 'src');
  return fs
    .readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(ts|html|css)$/.test(f) && !f.endsWith('.test.ts'))
    .map((f) => fs.readFileSync(path.join(dir, f), 'utf8'));
}

function main(): void {
  const cps = [...usedCodepoints(sourceTexts())].sort((a, b) => a - b);
  const unicodes = cps.map((c) => c.toString(16).padStart(4, '0')).join(',');
  const bin = process.env.PYFTSUBSET ?? 'pyftsubset';
  for (const name of FONTS) {
    const src = path.join(ROOT, 'tools/fonts', `${name}.ttf`);
    const out = path.join(ROOT, 'public/fonts', `${name}.woff2`);
    execFileSync(bin, [
      src,
      `--unicodes=${unicodes}`,
      '--layout-features=*',
      '--no-hinting',
      '--flavor=woff2',
      `--output-file=${out}`,
    ]);
    console.log(`${name}: ${fs.statSync(src).size} -> ${fs.statSync(out).size} bytes`);
  }
  console.log(`${cps.length} characters kept`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) main();
