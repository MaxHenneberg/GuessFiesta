import { resultCube, solvedLabel } from './result-link.js';

const shareDate = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'UTC' });

export function previewRows(rows, visibleAttempts) {
  return rows.length <= visibleAttempts ? rows :
    [...rows.slice(0, visibleAttempts - 1), null, rows[rows.length - 1]];
}

export function previewLines(rows, visibleAttempts) {
  return previewRows(rows, visibleAttempts).map(row => row ? row.map(resultCube).join('') : '…');
}

function shareText({ date, rows }, visibleAttempts) {
  const title = 'GuessFiesta · Monster · ' + shareDate.format(new Date(date + 'T12:00:00Z'));
  return [title, solvedLabel(rows.length), '', ...previewLines(rows, visibleAttempts)].join('\n');
}

export function discordMessage(result, link) {
  return shareText(result, 32) + '\n\n' + link;
}

export function twitterIntent(result, link) {
  const composer = new URL('https://x.com/intent/tweet');
  composer.searchParams.set('text', shareText(result, 8));
  composer.searchParams.set('url', link);
  return composer.href;
}
