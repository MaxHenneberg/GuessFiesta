import assert from 'node:assert/strict';
import test from 'node:test';
import { dayLink, readDay } from '../src/day-result.js';
import { dayIntent } from '../src/social-share.js';
import worker from '../worker/index.js';

const base = 'https://example.test/previews/pr-123/';
const date = '2026-12-17';

test('daily snapshot uses Pages and carries just scores, masks and short codes', () => {
  const miss = ['different', 'match', 'partial', 'higher'];
  const round = { guesses: ['Secret', 'Answer'], solved: true, rows: [miss, miss] };
  const failed = { guesses: ['A', 'B', 'C', 'D', 'E', 'F'], solved: false, rows: Array(6).fill(miss) };
  const rounds = new Map([
    ['monster', round], ['gebiete', failed], ['npc', { distances: [0, 1, 18] }], ['skill', round],
  ]);
  const link = dayLink(base, date, 'skill', rounds, '', { current: 13, tier: 4 });
  assert.ok(link.startsWith(base + 'ergebnis/tag.html?'));
  assert.doesNotMatch(link, /Secret|Answer/);
  const day = readDay(new URL(link), 'tag');
  assert.equal(day.date, date);
  assert.equal(day.streak, 13);
  assert.equal(day.tier, 4);
  assert.equal(day.source, 'skill');
  assert.equal(day.results.get('npc').total, 19);
  assert.equal(day.results.get('skill').skillTarget, true);
  assert.deepEqual(day.results.get('monster').rows, [[false, true, false, false], [true, true, true, true]]);
  assert.equal(day.results.get('gebiete').solved, false);
  const intent = new URL(dayIntent(day, link)).searchParams;
  assert.equal(intent.get('url'), link);
  assert.match(intent.get('text'), /Gebiete · Nicht gelöst nach 6 Versuchen./);
  assert.match(intent.get('text'), /NPCs · 19 Schritte/);
  assert.ok(intent.get('text').length + 24 <= 280);
});

test('missing, ambiguous or malformed daily results are rejected', () => {
  for (const suffix of ['', '&npc=0.1', '&npc=0.-1.2', '&npc=0.2.19', '&npc=0.0.0&npc=1.2.3',
    '&npc=0.0.0&skill=wf.a&skill=wf.b', '&npc=0.0.0&monster=lf.a', '&npc=0.0.0&von=skill',
    '&npc=0.0.0&tag=2026-12-17', '&monster=wf.a', '&npc=0.0.0&skill=' + 'f'.repeat(65)]) {
    assert.equal(readDay(new URL(base + '?tag=' + date + '&von=npc' + suffix), 'tag'), null, suffix);
  }
  assert.equal(readDay(new URL(base + '?tag=2026-02-29&von=npc&npc=0.0.0'), 'tag'), null);
});

test('daily shares give crawlers a spoiler-free card and send players to their own preview', async () => {
  const miss = Array(4).fill('different');
  const won = { guesses: ['Secret', 'Answer'], solved: true, rows: [miss, miss] };
  const lost = { guesses: [...'abcdef'], solved: false, rows: Array(6).fill(miss) };
  const rounds = new Map([
    ['monster', won], ['gebiete', lost], ['npc', { distances: [0, 1, 0] }], ['skill', won],
  ]);
  const link = dayLink(base, date, 'npc', rounds, 'https://worker.test/', { current: 13, tier: 4 });
  assert.ok(link.startsWith('https://worker.test/?p=123&tag='));
  for (const agent of ['Discordbot/2.0', 'Twitterbot/1.0']) {
    const response = worker.fetch(new Request(link, { headers: { 'User-Agent': agent } }));
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /og:title" content="GuessFiesta · 13 Tage in Serie · Diamond"/);
    assert.match(html, /og:description" content="Monster 2\/6 · Gebiete nicht gelöst · NPCs 1 Schritt · Skill 2\/6 · Taler nicht geteilt"/);
    assert.doesNotMatch(html, /http-equiv="refresh"|Secret|Answer/);
    const image = new URL(html.match(/og:image" content="([^"]+)"/)[1].replaceAll('&amp;', '&'));
    assert.deepEqual(readDay(image, 'tag'), readDay(new URL(link), 'tag'));
    assert.equal((await worker.fetch(new Request(image))).headers.get('Content-Type'), 'image/png');
  }
  const html = await worker.fetch(new Request(link)).text();
  const target = new URL(html.match(/content="0;url=([^"]+)"/)[1].replaceAll('&amp;', '&'));
  assert.equal(target.pathname, '/GuessFiesta/previews/pr-123/ergebnis/tag.html');
  assert.deepEqual(readDay(target, 'tag'), readDay(new URL(link), 'tag'));
});

test('legacy links omit streaks and invalid snapshots never generate cards', async () => {
  for (const [page, query] of [['monster', 'r=v2.2026-04-06.wf.t'], ['tag', 'tag=2026-04-06&von=npc&npc=0.1.0']]) {
    const link = base + '?' + query;
    assert.equal(readDay(new URL(link), page).streak, undefined);
    for (const suffix of ['tier=1', 'streak=1', 'streak=0&tier=1', 'streak=-1&tier=1', 'streak=01&tier=1',
      'streak=100000&tier=1', 'streak=3&tier=0', 'streak=2&tier=6', 'streak=2&tier=1&tier=1',
      'streak=1&streak=2&tier=1', 'streak=1.5&tier=1', 'streak=NaN&tier=1']) {
      const bad = new URL(link + '&' + suffix);
      assert.equal(readDay(bad, page), null);
      assert.equal(worker.fetch(new Request(bad)).status, 400);
      bad.pathname = '/preview.png';
      assert.equal((await worker.fetch(new Request(bad))).status, 400);
    }
  }
});
