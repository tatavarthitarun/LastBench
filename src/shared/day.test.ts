import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classroomFor, dayNumber, FLAGS } from './day.ts';

// Monday 9 Nov 2026, UTC
const MONDAY = dayNumber(Date.UTC(2026, 10, 9, 12));

await test('classroomFor follows the weekday', () => {
  const week = ['in', 'us', 'jp', 'uk', 'br', 'ng', 'au'];
  week.forEach((id, i) => assert.equal(classroomFor(MONDAY + i), id));
  assert.equal(classroomFor(MONDAY + 7), 'in');
  assert.equal(classroomFor(MONDAY - 1), 'au');
});

await test('dayNumber is stable within a UTC day and steps at midnight', () => {
  const start = Date.UTC(2026, 10, 12);
  assert.equal(dayNumber(start), dayNumber(start + 86399999));
  assert.equal(dayNumber(start + 86400000), dayNumber(start) + 1);
});

await test('every classroom has a flag', () => {
  for (let i = 0; i < 7; i++) assert.ok(FLAGS[classroomFor(MONDAY + i)]);
});
