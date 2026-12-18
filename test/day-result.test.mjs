import assert from 'node:assert/strict';
import test from 'node:test';
import { dayLink, readDay } from '../src/day-result.js';
import { dayIntent } from '../src/social-share.js';

const base = 'https://example.test/previews/pr-123/';
const date = '2026-12-17';

test('daily snapshot uses Pages and carries just scores, masks and short codes', () => {
  const miss = ['different', 'match', 'partial', 'higher'];
  const round = { guesses: ['Secret', 'Answer'], solved: true, rows: [miss, miss] };
  const failed = { guesses: ['A', 'B', 'C', 'D', 'E', 'F'], solved: false, rows: Array(6).fill(miss) };
  const rounds = new Map([
    ['monster', round], ['gebiete', failed], ['npc', { distances: [0, 1, 18] }], ['skill', round],
  ]);
  const link = dayLink(base, date, 'skill', rounds, 'https://worker.test/');
  assert.ok(link.startsWith(base + 'ergebnis/tag.html?'));
  assert.doesNotMatch(link, /Secret|Answer/);
  const day = readDay(new URL(link), 'tag');
  assert.equal(day.date, date);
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
