import assert from 'node:assert/strict';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import { createResultLink, maxSharedAttempts, readResultLink } from '../src/result-link.js';
import { discordMessage, twitterIntent } from '../src/social-share.js';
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
  assert.equal(share, endpoint + '?p=2&r=v1.2026-04-06.8f&card=2');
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
  assert.ok(html.includes('property="og:image" content="https://result.example.test/preview.png?r=v1.2026-04-06.8f&amp;card=2"'));
  assert.ok(html.includes('name="twitter:image" content="https://result.example.test/preview.png?r=v1.2026-04-06.8f&amp;card=2"'));
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /property="og:image:alt" content="GuessFiesta · Monster Gelöst in 2 Versuchen. 🟩🟥🟥🟥 🟩🟩🟩🟩"/);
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

test('Discord and Twitter share the same bounded spoiler-free result and deep link', () => {
  const longGuesses = Array.from({ length: maxSharedAttempts }, () => guesses[0]);
  const link = createResultLink(base, date, longGuesses, endpoint);
  const result = readResultLink(new URL(link));
  const discord = discordMessage(result, link);
  const twitter = new URL(twitterIntent(result, link));
  const tweet = twitter.searchParams.get('text');

  assert.ok(discord.length <= 2000);
  assert.match(discord, /^GuessFiesta · Monster · 06\.04\.2026\nGelöst in 1000 Versuchen\./);
  assert.match(discord, /🟩🟥🟥🟥\n…\n🟩🟩🟩🟩\n\nhttps:\/\//);
  assert.equal(discord.split('\n').at(-1), link);
  assert.doesNotMatch(discord, /Schnecke|Magmaton|partial|near-higher/);
  assert.equal(twitter.origin + twitter.pathname, 'https://x.com/intent/tweet');
  assert.equal(twitter.searchParams.get('url'), link);
  assert.ok(tweet.length + 24 <= 280);
  assert.match(tweet, /\n…\n🟩🟩🟩🟩$/);
  assert.doesNotMatch(tweet, /Schnecke|Magmaton|partial|near-higher/);
});

function pngChunks(png) {
  const chunks = new Map();
  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    const kind = png.toString('ascii', offset + 4, offset + 8);
    chunks.set(kind, png.subarray(offset + 8, offset + 8 + length));
    offset += length + 12;
  }
  return chunks;
}

test('the public preview is a real 1200×600 PNG with the expected row colors', async () => {
  const url = endpoint + 'preview.png?r=v1.2026-04-06.8f&card=2';
  const response = await worker.fetch(new Request(url));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Type'), 'image/png');
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);

  const chunks = pngChunks(bytes);
  const header = chunks.get('IHDR');
  const palette = chunks.get('PLTE');
  assert.equal(header.readUInt32BE(0), 1200);
  assert.equal(header.readUInt32BE(4), 600);
  const pixels = inflateSync(chunks.get('IDAT'));
  const pixelAt = (x, y) => {
    const index = pixels[y * 1201 + x + 1] * 3;
    return [...palette.subarray(index, index + 3)];
  };
  assert.deepEqual(pixelAt(447, 249), [80, 196, 128]);
  assert.deepEqual(pixelAt(549, 249), [222, 79, 103]);
  assert.deepEqual(pixelAt(549, 351), [80, 196, 128]);

  const head = await worker.fetch(new Request(url, { method: 'HEAD' }));
  assert.equal(head.status, 200);
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  const invalid = await worker.fetch(new Request(endpoint + 'preview.png?r=invalid'));
  assert.equal(invalid.status, 400);
});

test('the share endpoint allows crawlers to request its public cards', async () => {
  const response = worker.fetch(new Request(endpoint + 'robots.txt'));
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Content-Type'), /^text\/plain/);
  assert.equal(await response.text(), 'User-agent: *\nDisallow:\n');
});
