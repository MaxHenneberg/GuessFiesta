import { createResultLink, readResultLink, readToken, resultCategories, resultToken, setPreview, validDate } from './result-link.js';
import { columns, rows, roundCount } from './npc.js';

// The separately deployed result worker only supports the original four categories.
export const categories = ['monster', 'gebiete', 'npc', 'skill'];
export const gameCategories = [...categories, 'taler'];

export function categoryLabel(key) {
  if (key === 'taler') return 'Taler';
  return key === 'npc' ? 'NPCs' : resultCategories[key].label;
}

export function steps(n) {
  return n + (n === 1 ? ' Schritt' : ' Schritte');
}

export const dayCardRevision = '6';

export function dayLink(base, date, source, rounds, endpoint, { current, tier }) {
  if (rounds.has('taler') || tier > categories.length) endpoint = '';
  let link;
  if (rounds.size === 1 && resultCategories[source]) {
    const round = rounds.get(source);
    link = new URL(createResultLink(base, date, round.rows, endpoint, source, round));
    if (source === 'skill') link.searchParams.set('hinweis', 'zielart');
  } else {
    link = endpoint ? new URL(endpoint) : new URL('ergebnis/tag.html', base);
    if (endpoint) setPreview(link, new URL(base));
    link.searchParams.set('tag', date);
    link.searchParams.set('von', source);
    for (const key of gameCategories) {
      const round = rounds.get(key);
      if (!round) continue;
      if (key === 'taler') {
        link.searchParams.set(key, round.stage + '.' + round.difference);
        continue;
      }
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

export function readDay(url, page, supported = categories) {
  const day = readRounds(url, page, supported);
  const params = url.searchParams;
  if (!day || (!params.has('streak') && !params.has('tier'))) return day;
  const streak = params.getAll('streak');
  const tier = params.getAll('tier');
  if (streak.length !== 1 || !/^[1-9]\d{0,4}$/.test(streak[0]) ||
      tier.length !== 1 || !/^[1-9]$/.test(tier[0]) || Number(tier[0]) > supported.length ||
      Number(tier[0]) < day.results.size) return null;
  return { ...day, streak: Number(streak[0]), tier: Number(tier[0]) };
}

function readRounds(url, page, supported) {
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
  for (const key of supported) {
    if (!params.has(key)) continue;
    const values = params.getAll(key);
    if (values.length !== 1 || values[0].length > 64) return null;
    if (key === 'taler') {
      if (!/^[123]\.(0|[1-9]\d{0,5})$/.test(values[0])) return null;
      const [stage, difference] = values[0].split('.').map(Number);
      results.set(key, { stage, difference });
    } else if (key === 'npc') {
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
