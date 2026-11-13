import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goalLine } from './goal.ts';
import { makeLevel } from './level.ts';

await test('goal names today’s pieces', () => {
  assert.equal(goalLine(['eraser', 'eraser']), 'Knock both erasers off the page');
  assert.equal(goalLine(['sharpener', 'eraser']), 'Knock the eraser and the sharpener off the page');
  assert.equal(goalLine(['pen', 'pen']), 'Knock both red pens off the page');
  assert.equal(goalLine(['pen']), 'Knock the red pen off the page');
  assert.equal(goalLine(['eraser', 'eraser', 'eraser']), 'Knock all three erasers off the page');
  assert.equal(
    goalLine(['sharpener', 'pen', 'eraser']),
    'Knock the red pen, the eraser and the sharpener off the page'
  );
  assert.equal(goalLine([]), 'Knock the others off the page');
});

await test('every day of a year has a goal that mentions each rival kind', () => {
  for (let day = 1; day <= 365; day++) {
    const rivals = makeLevel(day).pieces.filter((p) => p.owner === 'rival').map((p) => p.kind);
    const g = goalLine(rivals);
    for (const k of rivals) assert.ok(g.includes(k === 'pen' ? 'red pen' : k), `${day}: ${g}`);
  }
});
