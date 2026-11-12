import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOnBook, judge } from './rules.ts';

await test('mine off the book loses even if all rivals are off', () => {
  assert.equal(
    judge({ myOnBook: false, rivalsOnBook: 0, flicksLeft: 2, caught: false }),
    'lost'
  );
});

await test('no rivals left and mine on the book wins', () => {
  assert.equal(
    judge({ myOnBook: true, rivalsOnBook: 0, flicksLeft: 0, caught: false }),
    'won'
  );
});

await test('no flicks left with rivals still on loses', () => {
  assert.equal(
    judge({ myOnBook: true, rivalsOnBook: 1, flicksLeft: 0, caught: false }),
    'lost'
  );
});

await test('otherwise still playing', () => {
  assert.equal(
    judge({ myOnBook: true, rivalsOnBook: 2, flicksLeft: 3, caught: false }),
    'playing'
  );
  assert.equal(
    judge({ myOnBook: true, rivalsOnBook: 1, flicksLeft: 1, caught: false }),
    'playing'
  );
});

await test('caught loses even when every rival is off', () => {
  assert.equal(
    judge({ myOnBook: true, rivalsOnBook: 0, flicksLeft: 2, caught: true }),
    'lost'
  );
});

await test('isOnBook: edges count as on, just outside is off', () => {
  const page = { x: 20, y: 70, w: 320, h: 520 };
  assert.equal(isOnBook(20, 70, page), true);
  assert.equal(isOnBook(340, 590, page), true);
  assert.equal(isOnBook(180, 300, page), true);
  assert.equal(isOnBook(19.9, 300, page), false);
  assert.equal(isOnBook(340.1, 300, page), false);
  assert.equal(isOnBook(180, 69.9, page), false);
  assert.equal(isOnBook(180, 590.1, page), false);
});
