import assert from 'node:assert/strict';
import test from 'node:test';
import { createResultLink, maxSharedAttempts, readResultLink } from '../src/result-link.js';
import worker from '../worker/index.js';

const base = 'https://maxhenneberg.github.io/GuessFiesta/previews/pr-2/';
const endpoint = 'https://result.example.test/';
const date = '2026-04-06';
const guesses = [
  ['match', 'partial', 'near-higher', 'unknown'],
  ['match', 'match', 'match', 'unknown'],
];

test('the result URL carries only a date and red or green comparisons', () => {
  const local = new URL(createResultLink(base, date, guesses));
  assert.equal(local.href, base + 'ergebnis/monster.html?r=v1.2026-04-06.8f');
  assert.deepEqual(readResultLink(local), {
    date,
    rows: [[true, false, false, false], [true, true, true, true]],
  });

  const share = createResultLink(base, date, guesses, endpoint);
  assert.equal(share, endpoint + '?p=2&r=v1.2026-04-06.8f');
  assert.deepEqual(readResultLink(new URL(share)), readResultLink(local));
});

test('share links reject missing, duplicate, malformed and oversized results', () => {
  const bad = ['', 'v2.2026-04-06.f', 'v1.2025-02-29.f', 'v1.2026-04-06.8',
    'v1.2026-04-06.wf', 'v1.2026-04-06.' + 'f'.repeat(maxSharedAttempts + 1)];
  for (const token of bad) assert.equal(readResultLink(new URL(endpoint + '?r=' + token)), null, token);
  assert.equal(readResultLink(new URL(endpoint + '?r=v1.2026-04-06.f&r=v1.2026-04-06.f')), null);
  assert.throws(() => createResultLink(base, '2026-02-30', guesses));
  assert.throws(() => createResultLink(base, date, [['match']]));
  assert.equal(readResultLink(new URL(endpoint + '?r=v1.2024-02-29.f')).date, '2024-02-29');
});

test('the raw Discord response has the actual colored rows and an accessible standalone result', async () => {
  const link = createResultLink(base, date, guesses, endpoint);
  const request = new Request(link, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)' } });
  const response = worker.fetch(request);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Content-Type'), /^text\/html/);
  assert.equal(response.headers.get('Cache-Control'), 'no-store, no-transform');
  const html = await response.text();
  assert.match(html, /property="og:type" content="rich"/);
  assert.ok(html.includes('property="og:description" content="Gelöst in 2 Versuchen.&#10;🟩🟥🟥🟥&#10;🟩🟩🟩🟩"'));
  assert.ok(html.includes('aria-label="Hinweismuster"'));
  assert.ok(html.includes('href="' + base + '"'));
  assert.doesNotMatch(html, /<script|monster\.csv|static\.wikia|↑|↓/);
});

test('long Discord previews are compact while the full result remains available', async () => {
  const rows = Array.from({ length: 14 }, () => ['different', 'different', 'match', 'different']);
  const response = worker.fetch(new Request(createResultLink(base, date, rows, endpoint)));
  const html = await response.text();
  assert.ok(html.includes('&#10;…&#10;🟩🟩🟩🟩'));
  assert.equal((html.match(/<th scope="row">/g) || []).length, rows.length);
});

test('invalid links show recovery and an invalid preview id cannot change the site', async () => {
  const response = worker.fetch(new Request(endpoint + '?r=invalid'));
  assert.equal(response.status, 400);
  assert.match(await response.text(), /Dieser Ergebnislink ist ungültig oder unvollständig/);
  const forged = worker.fetch(new Request(endpoint + '?r=v1.2026-04-06.f&p=https://example.com/'));
  const markup = await forged.text();
  assert.ok(markup.includes('href="https://maxhenneberg.github.io/GuessFiesta/"'));
  assert.ok(!markup.includes('example.com'));
  const head = worker.fetch(new Request(endpoint + '?r=v1.2026-04-06.f', { method: 'HEAD' }));
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.equal(worker.fetch(new Request(endpoint, { method: 'POST' })).status, 405);
});
