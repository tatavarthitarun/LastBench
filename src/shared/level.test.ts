import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeLevel } from './level.ts';
import { rivalMix } from './pieces.ts';

const MIN_APART = 70;

await test('same day gives an identical level', () => {
  assert.deepEqual(makeLevel(42), makeLevel(42));
});

await test('different days give different desks', () => {
  assert.notDeepEqual(makeLevel(1).pieces, makeLevel(2).pieces);
});

await test('365 days: pieces inside the page, two rivals, spacing respected', () => {
  for (let day = 1; day <= 365; day++) {
    const level = makeLevel(day);
    const { page, pieces } = level;
    assert.equal(
      pieces.filter((p) => p.owner === 'me').length,
      1,
      `day ${day}`
    );
    assert.equal(
      pieces.filter((p) => p.owner === 'rival').length,
      2,
      `day ${day}`
    );
    for (const p of pieces) {
      assert.ok(p.x >= page.x && p.x <= page.x + page.w, `day ${day} x`);
      assert.ok(p.y >= page.y && p.y <= page.y + page.h, `day ${day} y`);
    }
    for (let i = 0; i < pieces.length; i++) {
      for (let j = i + 1; j < pieces.length; j++) {
        const a = pieces[i];
        const b = pieces[j];
        assert.ok(a && b);
        assert.ok(
          Math.hypot((a?.x ?? 0) - (b?.x ?? 0), (a?.y ?? 0) - (b?.y ?? 0)) >=
            MIN_APART,
          `day ${day} pieces ${i},${j} too close`
        );
      }
    }
  }
});

await test('rivals follow the daily piece mix', () => {
  for (let day = 1; day <= 60; day++) {
    const kinds = makeLevel(day)
      .pieces.filter((p) => p.owner === 'rival')
      .map((p) => p.kind);
    assert.deepEqual(kinds, rivalMix(day), `day ${day}`);
    const me = makeLevel(day).pieces.find((p) => p.owner === 'me');
    assert.equal(me?.kind, 'pen', `day ${day}`);
  }
});
