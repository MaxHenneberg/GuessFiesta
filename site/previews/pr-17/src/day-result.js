import { createResultLink, readResultLink, readToken, resultCategories, resultToken, validDate } from './result-link.js';
import { columns, rows, roundCount } from './npc.js';

export const categories = ['monster', 'gebiete', 'npc', 'skill'];

export function categoryLabel(key) {
  return key === 'npc' ? 'NPCs' : resultCategories[key].label;
}

export function steps(n) {
  return n + (n === 1 ? ' Schritt' : ' Schritte');
}

// Keep single-puzzle cards on the existing service. Its redirect only forwards
// the r parameter, so a whole day's results travel directly to Pages.
export function dayLink(base, date, source, rounds, endpoint) {
  if (rounds.size === 1 && source !== 'npc') {
    const round = rounds.get(source);
    return createResultLink(base, date, round.rows, endpoint, source, round);
  }
  const link = new URL('ergebnis/tag.html', base);
  link.searchParams.set('tag', date);
  link.searchParams.set('von', source);
  for (const key of categories) {
    const round = rounds.get(key);
    if (!round) continue;
    const value = key === 'npc' ? round.distances.join('.')
      : resultToken(date, round.rows, round).slice(('v2.' + date + '.').length);
    link.searchParams.set(key, value);
  }
  return link.href;
}

export function readDay(url, page) {
  if (page !== 'tag') {
    const result = readResultLink(url);
    return result && { date: result.date, source: page, results: new Map([[page, result]]) };
  }

  const params = url.searchParams;
  const date = params.get('tag');
  const source = params.get('von');
  if (params.getAll('tag').length !== 1 || !validDate(date) || params.getAll('von').length !== 1) return null;
  const results = new Map();
  for (const key of categories) {
    if (!params.has(key)) continue;
    const values = params.getAll(key);
    if (values.length !== 1 || values[0].length > 64) return null;
    if (key === 'npc') {
      const parts = values[0].split('.');
      const max = rows.length + columns.length - 2;
      if (parts.length !== roundCount || parts.some(n => !/^(0|[1-9]\d?)$/.test(n) || Number(n) > max)) return null;
      const distances = parts.map(Number);
      results.set(key, { distances, total: distances.reduce((a, b) => a + b, 0) });
    } else {
      const result = readToken('v2.' + date + '.' + values[0]);
      if (!result) return null;
      results.set(key, { ...result, skillTarget: key === 'skill' });
    }
  }
  return results.has(source) ? { date, source, results } : null;
}
