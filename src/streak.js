import { validDate } from './result-link.js';
import { gameCategories as categories } from './day-result.js';

export const flameNames = ['', 'Feuer', 'Gold', 'Emerald', 'Diamond', 'Amethyst'];
export const dayLabel = n => n + (n === 1 ? ' Tag' : ' Tage');

// Keep a canonical list so restoring a tab or finishing in another order
// cannot award a second flame upgrade for the same category.
export function completedCategories(keys) {
  const completed = new Set(keys);
  return categories.filter(key => completed.has(key));
}

// ISO dates represent Berlin calendar days. UTC arithmetic avoids 23/25-hour days.
function shift(day, offset) {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function streakFor(days, today) {
  const played = new Set([...days].filter(day => validDate(day) && day <= today).sort());
  const protectedDays = new Set();
  let current = 0;
  let best = 0;
  let freeze = false;
  let last;

  function bridge(until) {
    if (!last || shift(last, 1) === until) return;
    if (freeze) {
      protectedDays.add(shift(last, 1));
      freeze = false;
      if (shift(last, 2) === until) return;
    }
    current = 0;
  }

  for (const day of played) {
    bridge(day);
    current++;
    if (current % 7 === 0) freeze = true;
    best = Math.max(best, current);
    last = day;
  }
  // Today is still open, so only account for gaps through yesterday.
  if (last !== today) bridge(today);
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = shift(today, index - 6);
    return { date, state: played.has(date) ? 'played' : protectedDays.has(date) ? 'protected' : 'empty' };
  });
  return { current, best, freeze, week, done: played.has(today) };
}
