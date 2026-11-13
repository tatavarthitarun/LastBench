import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PIECE_KINDS,
  RIVAL_BODY,
  RIVAL_COUNT,
  rivalMix,
  STRIKER,
} from './pieces.ts';

await test('same day gives the same mix', () => {
  for (let day = 1; day <= 50; day++)
    assert.deepEqual(rivalMix(day), rivalMix(day));
});

await test('every day has at least one rival and only known kinds', () => {
  for (let day = 1; day <= 365; day++) {
    const mix = rivalMix(day);
    assert.ok(mix.length >= 1, `day ${day}`);
    assert.equal(mix.length, RIVAL_COUNT, `day ${day}`);
    for (const k of mix) assert.ok(PIECE_KINDS.includes(k), `day ${day} ${k}`);
  }
});

await test('the mix changes across days and every kind shows up in a month', () => {
  const seen = new Set<string>();
  const mixes = new Set<string>();
  for (let day = 1; day <= 30; day++) {
    const mix = rivalMix(day);
    mix.forEach((k) => seen.add(k));
    mixes.add(mix.join(','));
  }
  assert.equal(seen.size, PIECE_KINDS.length);
  assert.ok(mixes.size >= 4, `only ${mixes.size} different mixes`);
});

await test('striker tuning is locked', () => {
  assert.deepEqual(
    {
      frictionAir: STRIKER.frictionAir,
      restitution: STRIKER.restitution,
      density: STRIKER.density,
    },
    { frictionAir: 0.022, restitution: 0.75, density: 0.002 }
  );
});

await test('each kind has its own feel', () => {
  const { pen, eraser, sharpener } = RIVAL_BODY;
  assert.ok(eraser.frictionAir > pen.frictionAir, 'eraser stops shorter');
  assert.ok(eraser.restitution < pen.restitution, 'eraser bounces less');
  assert.ok(sharpener.density > pen.density, 'sharpener is heavier');
  assert.ok(sharpener.w * sharpener.h < pen.w * pen.h, 'sharpener is smaller');
});
