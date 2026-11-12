import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyWin, currentStreak, EMPTY_STREAK } from './streak.ts';

await test('first win starts a streak of 1', () => {
  const s = applyWin(EMPTY_STREAK, 10, 1000);
  assert.deepEqual(s, {
    lastWonDay: 10,
    streak: 1,
    best: 1,
    bestReachedAt: 1000,
  });
});

await test('consecutive days increment', () => {
  let s = applyWin(EMPTY_STREAK, 10, 1000);
  s = applyWin(s, 11, 2000);
  s = applyWin(s, 12, 3000);
  assert.equal(s.streak, 3);
  assert.equal(s.best, 3);
  assert.equal(s.bestReachedAt, 3000);
});

await test('second win on the same day changes nothing', () => {
  const once = applyWin(EMPTY_STREAK, 10, 1000);
  assert.equal(applyWin(once, 10, 9999), once);
});

await test('a one-day gap resets to 1 but keeps best', () => {
  let s = applyWin(EMPTY_STREAK, 10, 1000);
  s = applyWin(s, 11, 2000);
  s = applyWin(s, 13, 3000);
  assert.equal(s.streak, 1);
  assert.equal(s.best, 2);
  assert.equal(s.bestReachedAt, 2000);
});

await test('currentStreak is 0 after a missed day, kept if won yesterday or today', () => {
  let s = applyWin(EMPTY_STREAK, 10, 1000);
  s = applyWin(s, 11, 2000);
  assert.equal(currentStreak(s, 11), 2);
  assert.equal(currentStreak(s, 12), 2);
  assert.equal(currentStreak(s, 13), 0);
  assert.equal(s.best, 2);
  assert.equal(currentStreak(EMPTY_STREAK, 5), 0);
});
