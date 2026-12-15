import { resultCategories, resultCube, solvedLabel } from './result-link.js';

const shareDate = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'UTC' });

function previewRows(rows, visibleAttempts) {
  return rows.length <= visibleAttempts ? rows :
    [...rows.slice(0, visibleAttempts - 1), null, rows[rows.length - 1]];
}

function previewLines(rows, visibleAttempts) {
  return previewRows(rows, visibleAttempts).map(row => row ? row.map(resultCube).join('') : '…');
}

function shareText({ date, rows }, visibleAttempts, category) {
  const puzzle = resultCategories[category].label;
  const title = 'GuessFiesta · ' + puzzle + ' · ' + shareDate.format(new Date(date + 'T12:00:00Z'));
  return [title, solvedLabel(rows.length), '', ...previewLines(rows, visibleAttempts)].join('\n');
}

export function twitterIntent(result, link, category = 'monster') {
  const composer = new URL('https://x.com/intent/tweet');
  composer.searchParams.set('text', shareText(result, 8, category));
  composer.searchParams.set('url', link);
  return composer.href;
}
