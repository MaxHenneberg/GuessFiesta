import { createResultLink, readResultLink, readToken, resultCategories, resultToken, setPreview, validDate } from './result-link.js';
import { columns, rows, roundCount } from './npc.js';

export const categories = ['monster', 'gebiete', 'npc', 'skill'];

export function categoryLabel(key) {
  return key === 'npc' ? 'NPCs' : resultCategories[key].label;
}

export function steps(n) {
  return n + (n === 1 ? ' Schritt' : ' Schritte');
}

export const dayCardRevision = '5';

export function dayLink(base, date, source, rounds, endpoint, { current, tier }) {
  let link;
  if (rounds.size === 1 && source !== 'npc') {
    const round = rounds.get(source);
    link = new URL(createResultLink(base, date, round.rows, endpoint, source, round));
    if (source === 'skill') link.searchParams.set('hinweis', 'zielart');
  } else {
    link = endpoint ? new URL(endpoint) : new URL('ergebnis/tag.html', base);
    if (endpoint) setPreview(link, new URL(base));
    link.searchParams.set('tag', date);
    link.searchParams.set('von', source);
    for (const key of categories) {
      const round = rounds.get(key);
      if (!round) continue;
      const value = key === 'npc' ? round.distances.join('.')
        : resultToken(date, round.rows, round).slice(('v2.' + date + '.').length);
      link.searchParams.set(key, value);
    }
  }
  if (endpoint) link.searchParams.set('card', dayCardRevision);
  link.searchParams.set('streak', current);
  link.searchParams.set('tier', tier);
  return link.href;
}

export function readDay(url, page) {
  const day = readRounds(url, page);
  const params = url.searchParams;
  if (!day || (!params.has('streak') && !params.has('tier'))) return day;
  const streak = params.getAll('streak');
  const tier = params.getAll('tier');
  if (streak.length !== 1 || !/^[1-9]\d{0,4}$/.test(streak[0]) ||
      tier.length !== 1 || !/^[1-4]$/.test(tier[0]) || Number(tier[0]) < day.results.size) return null;
  return { ...day, streak: Number(streak[0]), tier: Number(tier[0]) };
}

function readRounds(url, page) {
  if (page !== 'tag') {
    if (url.searchParams.has('tag')) return null;
    const result = readResultLink(url);
    if (url.searchParams.has('streak') && !result?.codes) return null;
    return result && { date: result.date, source: page, results: new Map([[page, result]]) };
  }

  const params = url.searchParams;
  const date = params.get('tag');
  const source = params.get('von');
  if (params.has('r') || params.getAll('tag').length !== 1 || !validDate(date) || params.getAll('von').length !== 1) return null;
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
