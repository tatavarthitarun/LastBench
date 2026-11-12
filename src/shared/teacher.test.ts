import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COVER_MS,
  CROSS_MAX_MS,
  CROSS_MIN_MS,
  GAP_MAX_MS,
  GAP_MIN_MS,
  phaseAt,
  teacherSchedule,
  type Pass,
} from './teacher.ts';

await test('same day gives the same schedule, other days differ', () => {
  assert.deepEqual(teacherSchedule(42), teacherSchedule(42));
  assert.notDeepEqual(teacherSchedule(42), teacherSchedule(43));
});

await test('no pass before t=0 and the first one is not instant', () => {
  for (let day = 1; day <= 365; day++) {
    const s = teacherSchedule(day);
    assert.ok(s.length > 0);
    assert.ok((s[0]?.startMs ?? 0) >= GAP_MIN_MS);
  }
  assert.equal(phaseAt(teacherSchedule(7), 0), 'away');
});

await test('phases are right at the boundaries', () => {
  const s: Pass[] = [{ startMs: 5000, warnMs: 1000, crossMs: 2500 }];
  assert.equal(phaseAt(s, 4999), 'away');
  assert.equal(phaseAt(s, 5000), 'warning');
  assert.equal(phaseAt(s, 5999), 'warning');
  assert.equal(phaseAt(s, 6000), 'over');
  assert.equal(phaseAt(s, 8499), 'over');
  assert.equal(phaseAt(s, 8500), 'away');
});

await test('gaps, crossings and coverage stay in bounds for 365 days', () => {
  for (let day = 1; day <= 365; day++) {
    const s = teacherSchedule(day);
    let prevEnd = 0;
    for (const p of s) {
      assert.ok(p.crossMs >= CROSS_MIN_MS && p.crossMs <= CROSS_MAX_MS);
      assert.equal(p.warnMs, 1000);
      const gap = p.startMs - prevEnd;
      assert.ok(
        gap >= GAP_MIN_MS && gap <= GAP_MAX_MS,
        `day ${day} gap ${gap}`
      );
      prevEnd = p.startMs + p.warnMs + p.crossMs;
    }
    const last = s[s.length - 1];
    assert.ok(last && last.startMs <= COVER_MS);
    assert.ok(last.startMs + GAP_MAX_MS + 1000 + CROSS_MAX_MS > COVER_MS);
  }
});
