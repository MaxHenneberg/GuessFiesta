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

function validDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export function createResultLink(base, date, rows, endpoint, category = 'monster') {
  if (!validDate(date) || !rows.length || rows.length > maxSharedAttempts ||
    rows.some(row => row.length !== 4)) {
    throw new Error('Das Ergebnis kann nicht geteilt werden.');
  }
  const home = new URL(base);
  const page = Object.hasOwn(resultCategories, category) ? category : 'monster';
  const link = endpoint ? new URL(endpoint) : new URL('ergebnis/' + page + '.html', home);
  const preview = home.pathname.match(/\/previews\/pr-([1-9]\d{0,8})\/$/);
  if (endpoint && preview) link.searchParams.set('p', preview[1]);
  if (endpoint && page !== 'monster') link.searchParams.set('kategorie', page);
  const pattern = rows.map((row, index) => {
    if (index === rows.length - 1) return 'f';
    return row.reduce((bits, hint, field) => bits | (hint === 'match' ? 1 << (3 - field) : 0), 0).toString(16);
  }).join('');
  link.searchParams.set('r', 'v1.' + date + '.' + pattern);
  if (endpoint) link.searchParams.set('card', shareCardRevision);
  else if (page === 'skill') link.searchParams.set('hinweis', 'zielart');
  return link.href;
}

export function readResultLink(url) {
  const result = readPattern(url);
  if (result && url.searchParams.get('hinweis') === 'zielart') result.skillTarget = true;
  return result;
}

function readPattern(url) {
  const values = url.searchParams.getAll('r');
  if (values.length !== 1 || values[0].length > maxSharedAttempts + 14) return null;
  const match = values[0].match(/^v1\.(\d{4}-\d{2}-\d{2})\.([0-9a-f]*f)$/);
  if (!match || !validDate(match[1])) return null;

  return {
    date: match[1],
    rows: [...match[2]].map(hex => {
      const bits = parseInt(hex, 16);
      return [8, 4, 2, 1].map(mask => Boolean(bits & mask));
    }),
  };
}

export function solvedLabel(count) {
  return 'Gelöst in ' + count + (count === 1 ? ' Versuch.' : ' Versuchen.');
}

export function resultCube(match) {
  return match ? '🟩' : '🟥';
}
