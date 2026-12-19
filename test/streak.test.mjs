import test from 'node:test';
import assert from 'node:assert/strict';
import { completedCategories, flameNames, streakFor } from '../src/streak.js';

test('only different puzzle categories advance the tier, in any order', () => {
  const steps = ['other', 'npc', 'npc', 'skill', 'monster', 'gebiete', 'skill'];
  assert.deepEqual(steps.map((_, i) => flameNames[completedCategories(steps.slice(0, i + 1)).length]),
    ['', 'Feuer', 'Feuer', 'Gold', 'Emerald', 'Diamond', 'Diamond']);
  assert.deepEqual(completedCategories(steps), completedCategories(steps.toReversed()));
});

const dates = (...days) => days.map(n => '2026-03-' + String(n).padStart(2, '0'));
const seven = dates(1, 2, 3, 4, 5, 6, 7);

test('only unique completed dates count, and today stays open until midnight', () => {
  const history = ['2025-12-31', '2026-01-01', '2026-01-01', '2026-04-04', '2025-11-31', 'garbage'];
  const pending = streakFor(history, '2026-01-02');
  assert.equal(pending.current, 2);
  assert.equal(pending.done, false);
  assert.deepEqual(pending.week.slice(-3).map(d => d.state), ['played', 'played', 'empty']);
  const missed = streakFor(history, '2026-01-03');
  assert.equal(missed.current, 0);
  assert.equal(missed.best, 2);
  assert.equal(streakFor([...history, '2026-01-03'], '2026-01-03').current, 1);
  assert.equal(streakFor([], '2026-01-03').best, 0);
});

test('freeze covers exactly one missed day without incrementing or stacking', () => {
  assert.equal(streakFor(seven.slice(0, 6), '2026-03-07').freeze, false);
  assert.equal(streakFor(seven, '2026-03-08').freeze, true);
  const protectedDay = streakFor(seven, '2026-03-09');
  assert.equal(protectedDay.current, 7);
  assert.equal(protectedDay.freeze, false);
  assert.equal(protectedDay.week.at(-2).state, 'protected');
  assert.equal(streakFor(seven, '2026-03-10').current, 0);
  const continued = [...seven, ...dates(9, 10, 11, 12, 13, 14, 15)];
  assert.equal(streakFor(continued, '2026-03-15').current, 14);
  assert.equal(streakFor(continued, '2026-03-15').freeze, true);
  assert.equal(streakFor([...continued, ...dates(17)], '2026-03-17').current, 15);
  const broken = streakFor([...seven, ...dates(8, 9, 10, 11, 12, 13, 14, 17)], '2026-03-17');
  assert.equal(broken.current, 1);
  assert.equal(broken.best, 14);
  assert.equal(broken.freeze, false);
});

test('leap days and both daylight-saving transitions are consecutive calendar days', () => {
  for (const days of [
    ['2024-02-28', '2024-02-29', '2024-03-01'],
    dates(28, 29, 30),
    ['2026-10-24', '2026-10-25', '2026-10-26'],
  ]) {
    const result = streakFor(days.toReversed(), days.at(-1));
    assert.equal(result.current, 3);
    assert.deepEqual(result.week.slice(-3).map(d => d.date), days);
  }
});
