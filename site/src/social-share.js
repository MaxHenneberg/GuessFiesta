import { categoryLabel, steps } from './day-result.js';
import { taler } from './taler.js';
import { resultCategories, resultCube, resultLabel } from './result-link.js';

const shareDate = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'UTC' });

function previewRows(rows, visibleAttempts) {
  return rows.length <= visibleAttempts ? rows :
    [...rows.slice(0, visibleAttempts - 1), null, rows[rows.length - 1]];
}

function previewLines(rows, visibleAttempts) {
  return previewRows(rows, visibleAttempts).map(row => row ? row.map(resultCube).join('') : '…');
}

function shareText(result, visibleAttempts, category) {
  const { date, rows } = result;
  const puzzle = resultCategories[category].label;
  const title = 'GuessFiesta · ' + puzzle + ' · ' + shareDate.format(new Date(date + 'T12:00:00Z'));
  return [title, resultLabel(result), '', ...previewLines(rows, visibleAttempts)].join('\n');
}

export function dayIntent(day, link) {
  if (day.results.size === 1 && resultCategories[day.source]) {
    return twitterIntent(day.results.get(day.source), link, day.source);
  }
  const lines = ['GuessFiesta · ' + shareDate.format(new Date(day.date + 'T12:00:00Z'))];
  for (const [key, result] of day.results) {
    if (key === 'taler') {
      lines.push('Taler · All-In in Runde ' + result.stage + ' · ' + taler(result.difference) + ' Abstand');
      continue;
    }
    lines.push(categoryLabel(key) + ' · ' + (key === 'npc' ? steps(result.total) : resultLabel(result)));
  }
  return intent(lines.join('\n'), link);
}

export function twitterIntent(result, link, category = 'monster') {
  return intent(shareText(result, 8, category), link);
}

function intent(text, link) {
  const composer = new URL('https://x.com/intent/tweet');
  composer.searchParams.set('text', text);
  composer.searchParams.set('url', link);
  return composer.href;
}
