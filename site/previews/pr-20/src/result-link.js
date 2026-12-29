import { hashText } from './monster.js';

export const maxAttempts = 6;
export const maxSharedAttempts = 1000;
export const shareCardRevision = '4';

export const resultCategories = {
  monster: { label: 'Monster', columns: ['Klasse', 'Typ', 'Level', 'Fundort'] },
  gebiete: { label: 'Gebiete', columns: ['Typ', 'Level', 'Arten', 'Monster'] },
  skill: { label: 'Skill', columns: ['Klasse', 'Zielart', 'Lernlevel', 'Abklingzeit'] },
};

export function gameSuffix(category) {
  return category === 'monster' ? '' : '?kategorie=' + category;
}

export function validDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

// Compact identifiers let a recipient look up the exact variant even if the catalog is reordered.
export function guessCode(id) {
  return hashText(id).toString(36);
}

export function createResultLink(base, date, rows, endpoint, category = 'monster', round) {
  if (!validDate(date) || !rows.length || rows.length > maxSharedAttempts ||
    rows.some(row => row.length !== 4) || (round && (round.guesses.length !== rows.length ||
      rows.length > maxAttempts || (!round.solved && rows.length !== maxAttempts)))) {
    throw new Error('Das Ergebnis kann nicht geteilt werden.');
  }
  const home = new URL(base);
  const page = Object.hasOwn(resultCategories, category) ? category : 'monster';
  const suffix = round ? (round.solved ? '-w' + rows.length : '-l') : '';
  const link = endpoint ? new URL(endpoint) : new URL('ergebnis/' + page + suffix + '.html', home);
  if (endpoint) setPreview(link, home);
  if (endpoint && page !== 'monster') link.searchParams.set('kategorie', page);
  link.searchParams.set('r', resultToken(date, rows, round));
  if (endpoint) link.searchParams.set('card', shareCardRevision);
  else if (page === 'skill') link.searchParams.set('hinweis', 'zielart');
  return link.href;
}

export function setPreview(link, home) {
  const preview = home.pathname.match(/\/previews\/pr-([1-9]\d{0,8})\/$/);
  if (preview) link.searchParams.set('p', preview[1]);
}

export function resultToken(date, rows, round) {
  const pattern = rows.map((row, index) => {
    if (index === rows.length - 1 && (!round || round.solved)) return 'f';
    return row.reduce((bits, hint, field) => bits | (hint === 'match' ? 1 << (3 - field) : 0), 0).toString(16);
  }).join('');
  return round
    ? ['v2', date, (round.solved ? 'w' : 'l') + pattern, ...round.guesses.map(guessCode)].join('.')
    : 'v1.' + date + '.' + pattern;
}

export function readResultLink(url) {
  const result = readPattern(url);
  if (result && url.searchParams.get('hinweis') === 'zielart') result.skillTarget = true;
  return result;
}

function readPattern(url) {
  const values = url.searchParams.getAll('r');
  if (values.length !== 1 || values[0].length > maxSharedAttempts + 14) return null;
  return readToken(values[0]);
}

export function readToken(token) {
  const [version, date, score, ...codes] = token.split('.');
  if (!validDate(date) || !score) return null;
  const pattern = version === 'v2' ? score.slice(1) : score;
  if (version === 'v1') {
    if (codes.length || !/^[0-9a-f]*f$/.test(pattern)) return null;
  } else if (version === 'v2') {
    if (!/^[wl][0-9a-f]+$/.test(score) || pattern.length > maxAttempts ||
      (score[0] === 'w' ? !pattern.endsWith('f') : pattern.length !== maxAttempts) ||
      codes.length !== pattern.length || codes.some(code => !/^[0-9a-z]{1,7}$/.test(code)) ||
      new Set(codes).size !== codes.length) return null;
  } else return null;

  return {
    date,
    ...(version === 'v2' ? { codes, solved: score[0] === 'w' } : {}),
    rows: [...pattern].map(hex => {
      const bits = parseInt(hex, 16);
      return [8, 4, 2, 1].map(mask => Boolean(bits & mask));
    }),
  };
}

export function solvedLabel(count) {
  return 'Gelöst in ' + count + (count === 1 ? ' Versuch.' : ' Versuchen.');
}

export function resultLabel({ rows, solved }) {
  return solved === false ? 'Nicht gelöst nach ' + rows.length + ' Versuchen.' : solvedLabel(rows.length);
}

export function resultCube(match) {
  return match ? '🟩' : '🟥';
}
