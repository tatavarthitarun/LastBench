import { PIECE_KINDS, type PieceKind } from './pieces.ts';

const NAME: Record<PieceKind, [string, string]> = {
  pen: ['red pen', 'red pens'],
  eraser: ['eraser', 'erasers'],
  sharpener: ['sharpener', 'sharpeners'],
};

const WORDS = ['', 'one', 'both', 'three', 'four', 'five'];

/**
 * The round's goal in plain words, from today's rival pieces, for example
 * "Knock both erasers off the page" or "Knock the eraser and the sharpener off the page".
 */
export function goalLine(rivals: readonly PieceKind[]): string {
  const counts = PIECE_KINDS.map((k) => [k, rivals.filter((r) => r === k).length] as const).filter(
    ([, n]) => n > 0
  );
  if (counts.length === 0) return 'Knock the others off the page';
  const only = counts.length === 1 ? counts[0] : undefined;
  if (only) {
    const [k, n] = only;
    if (n === 1) return `Knock the ${NAME[k][0]} off the page`;
    if (n === 2) return `Knock both ${NAME[k][1]} off the page`;
    return `Knock all ${WORDS[n] ?? n} ${NAME[k][1]} off the page`;
  }
  const parts = counts.map(([k, n]) => (n === 1 ? `the ${NAME[k][0]}` : `the ${WORDS[n] ?? n} ${NAME[k][1]}`));
  const last = parts.pop() ?? '';
  return `Knock ${parts.join(', ')} and ${last} off the page`;
}
