import assert from 'node:assert/strict';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import { createResultLink, maxSharedAttempts, readResultLink } from '../src/result-link.js';
import { twitterIntent } from '../src/social-share.js';
import worker from '../worker/index.js';
import { rowCenters } from '../worker/day-art.js';
import { gameCategories } from '../src/day-result.js';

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
  assert.equal(share, endpoint + '?p=2&r=v1.2026-04-06.8f&card=4');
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

test('the raw Discord response uses the image for progress and retains an accessible standalone result', async () => {
  const link = createResultLink(base, date, guesses, endpoint);
  const request = new Request(link, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)' } });
  const response = worker.fetch(request);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Content-Type'), /^text\/html/);
  assert.equal(response.headers.get('Cache-Control'), 'no-store, no-transform');
  const html = await response.text();
  assert.match(html, /property="og:type" content="rich"/);
  assert.match(html, /property="og:title" content="GuessFiesta · Monster"/);
  assert.doesNotMatch(html, /(?:og|twitter):description/);
  assert.ok(html.includes('property="og:image" content="https://result.example.test/preview.png?r=v1.2026-04-06.8f&amp;card=4"'));
  assert.ok(html.includes('name="twitter:image" content="https://result.example.test/preview.png?r=v1.2026-04-06.8f&amp;card=4"'));
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /property="og:image:alt" content="GuessFiesta · Monster\. Gelöst in 2 Versuchen\. Grüne Felder zeigen Treffer, rote Felder Abweichungen\."/);
  assert.ok(html.includes('aria-label="Hinweismuster"'));
  assert.ok(html.includes('href="' + base + '"'));
  assert.doesNotMatch(html, /<script|monster\.csv|static\.wikia|↑|↓/);
});

test('the Discord area example returns a labeled card with three red rows and a green row', async () => {
  const home = 'https://maxhenneberg.github.io/GuessFiesta/';
  const link = endpoint + '?p=6&kategorie=gebiete&r=v1.2026-12-15.000f&card=4';
  const response = worker.fetch(new Request(link, { headers: { 'User-Agent': 'Discordbot/2.0' } }));
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /property="og:title" content="GuessFiesta · Gebiete"/);
  assert.match(html, /name="twitter:title" content="GuessFiesta · Gebiete"/);
  assert.match(html, /property="og:image:alt" content="GuessFiesta · Gebiete\. Gelöst in 4 Versuchen\./);
  assert.doesNotMatch(html, /<script|monster\.csv|static\.wikia|GuessFiesta · Monster|og:description/);
  const image = html.match(/property="og:image" content="([^"]+)"/)[1];
  assert.equal(image, endpoint + 'preview.png?r=v1.2026-12-15.000f&amp;card=4');
  assert.ok(html.includes('name="twitter:image" content="' + image + '"'));
  const pixelAt = await readPreviewPixels(image.replaceAll('&amp;', '&'));
  checkBrand(pixelAt);
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      assert.deepEqual(pixelAt(704 + 97 * column, 154 + 97 * row), row === 3 ? [80, 196, 128] : [222, 79, 103]);
    }
  }
  for (const [url, baseUrl] of [[link, home + 'previews/pr-6/'], [link.replace('p=6&', ''), home]]) {
    const page = await worker.fetch(new Request(url)).text();
    assert.ok(page.includes('name="theme-color" content="#080e27"'));
    assert.ok(page.includes('href="' + baseUrl + 'styles.css"'));
    assert.ok(page.includes('href="' + baseUrl + 'favicon.png"'));
    assert.ok(page.includes('class="brand" href="' + baseUrl + '?kategorie=gebiete"'));
    assert.ok(page.includes('class="result-action" href="' + baseUrl + '?kategorie=gebiete"'));
    assert.match(page, /15\. Dezember 2026/);
    assert.match(page, /<p class="category">Gebiete<\/p>/);
    assert.deepEqual([...page.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map(match => match[1]),
      ['Tipp', 'Typ', 'Level', 'Arten', 'Monster']);
  }
});

test('skill cards share a valid PNG, category and return link for previews and production', async () => {
  for (const home of [base, 'https://maxhenneberg.github.io/GuessFiesta/']) {
    const link = createResultLink(home, date, guesses, endpoint, 'skill');
    assert.equal(new URL(link).searchParams.get('kategorie'), 'skill');
    const response = worker.fetch(new Request(link));
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /property="og:title" content="GuessFiesta · Skill"/);
    assert.match(html, /name="twitter:title" content="GuessFiesta · Skill"/);
    assert.ok(html.includes('class="result-action" href="' + home + '?kategorie=skill"'));
    assert.deepEqual([...html.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map(match => match[1]),
      ['Tipp', 'Klasse', 'Buchstaben', 'Lernlevel', 'Abklingzeit']);
    const image = html.match(/property="og:image" content="([^"]+)"/)[1];
    assert.ok(html.includes('name="twitter:image" content="' + image + '"'));
    const pixelAt = await readPreviewPixels(image.replaceAll('&amp;', '&'));
    checkBrand(pixelAt);
    assert.deepEqual(pixelAt(704, 250), [80, 196, 128]);
    assert.deepEqual(pixelAt(801, 250), [222, 79, 103]);
    assert.deepEqual(pixelAt(801, 347), [80, 196, 128]);
  }
});

test('invalid or ambiguous categories never receive a misleading link card', async () => {
  for (const value of ['', 'other', 'gebiete&kategorie=monster', '__proto__', 'skill&kategorie=skill']) {
    const response = worker.fetch(new Request(endpoint + '?r=v1.2026-12-15.000f&kategorie=' + value));
    assert.equal(response.status, 400);
    assert.doesNotMatch(await response.text(), /og:image|twitter:image/);
  }
});

test('old share links still return the complete result and reference the current card image', async () => {
  const result = 'v1.2026-12-15.88c88888accc8f';
  for (const suffix of ['', '&card=2', '&card=3']) {
    const response = worker.fetch(new Request(endpoint + '?r=' + result + suffix));
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /preview\.png\?r=v1\.2026-12-15\.88c88888accc8f&amp;card=4/);
    assert.equal((html.match(/<th scope="row">/g) || []).length, 14);
  }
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

test('Twitter keeps bounded spoiler-free text and the full result link', () => {
  const longGuesses = Array.from({ length: maxSharedAttempts }, () => guesses[0]);
  const link = createResultLink(base, date, longGuesses, endpoint);
  const result = readResultLink(new URL(link));
  const twitter = new URL(twitterIntent(result, link));
  const tweet = twitter.searchParams.get('text');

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

async function readPreviewPixels(url) {
  const response = await worker.fetch(new Request(url));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Type'), 'image/png');
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);

  const chunks = pngChunks(bytes);
  const header = chunks.get('IHDR');
  const palette = chunks.get('PLTE');
  const width = header.readUInt32BE(0);
  assert.equal(width, 1200);
  assert.equal(header.readUInt32BE(4), 600);
  assert.ok(palette.length <= 256 * 3);
  const pixels = inflateSync(chunks.get('IDAT'));
  return (x, y) => {
    const index = pixels[y * (width + 1) + x + 1] * 3;
    return [...palette.subarray(index, index + 3)];
  };
}

function checkBrand(pixelAt) {
  assert.deepEqual(pixelAt(297, 200), [204, 50, 29]); // Red bookmark
  assert.deepEqual(pixelAt(313, 265), [255, 218, 128]); // Scroll
  assert.deepEqual(pixelAt(380, 250), [34, 51, 110]); // Blue medallion
  const wordmark = [];
  for (let x = 138; x <= 488; x += 4) {
    for (let y = 394; y <= 438; y += 4) wordmark.push(pixelAt(x, y));
  }
  assert.ok(wordmark.filter(pixel => pixel.join(',') === '255,223,87').length > 200);
}

test('the public preview is a real 1200×600 PNG with the GuessFiesta logo and the expected row colors', async () => {
  const url = endpoint + 'preview.png?r=v1.2026-04-06.8f&card=4';
  const pixelAt = await readPreviewPixels(url);
  checkBrand(pixelAt);
  assert.deepEqual(pixelAt(704, 250), [80, 196, 128]);
  assert.deepEqual(pixelAt(801, 250), [222, 79, 103]);
  assert.deepEqual(pixelAt(801, 347), [80, 196, 128]);

  const head = await worker.fetch(new Request(url, { method: 'HEAD' }));
  assert.equal(head.status, 200);
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  const invalid = await worker.fetch(new Request(endpoint + 'preview.png?r=invalid'));
  assert.equal(invalid.status, 400);
});

test('the full fourteen-attempt example and the final row of an exceptional game fit the image', async () => {
  const pattern = '88c88888accc8f';
  const pixelAt = await readPreviewPixels(endpoint + 'preview.png?r=v1.2026-12-15.' + pattern);
  const green = [80, 196, 128];
  const red = [222, 79, 103];
  for (const [row, hex] of [...pattern].entries()) {
    for (const [column, bit] of [8, 4, 2, 1].entries()) {
      assert.deepEqual(pixelAt(797 + column * 35, 72 + row * 35), parseInt(hex, 16) & bit ? green : red);
    }
  }

  const longPixelAt = await readPreviewPixels(endpoint + 'preview.png?r=v1.2026-12-15.' + '0'.repeat(999) + 'f');
  for (let row = 0; row < 15; row++) assert.deepEqual(longPixelAt(803, 67 + row * 31), red);
  assert.deepEqual(longPixelAt(803, 532), green);
});

test('the share endpoint allows crawlers to request its public cards', async () => {
  const response = worker.fetch(new Request(endpoint + 'robots.txt'));
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Content-Type'), /^text\/plain/);
  assert.equal(await response.text(), 'User-agent: *\nDisallow:\n');
});

test('day PNG renders distinct streak counts, tiers and scores, keeping NPC labels inside their row', async () => {
  const url = endpoint + 'preview.png?tag=2026-04-06&von=npc&npc=';
  const single = await readPreviewPixels(url + '0.1.0&streak=1&tier=1');
  const all = await readPreviewPixels(url + '18.18.18&monster=wf.a&gebiete=l000000.a.b.c.d.e.f&skill=wf.b&streak=99999&tier=4');
  for (const pixel of [single, all]) {
    assert.deepEqual(pixel(1143, rowCenters.npc), pixel(1143, rowCenters.npc + 90));
    assert.deepEqual(pixel(262, 415), [255, 223, 87]);
  }
  assert.notDeepEqual(single(235, 260), all(235, 260));
  assert.notDeepEqual(single(130, 411), all(130, 411));
  assert.notDeepEqual(single(1050, rowCenters.monster + 3), all(1050, rowCenters.monster + 3));
});

test('every game has a visible score row and Taler, All-In stage and Amethyst change the correct pixels', async () => {
  assert.deepEqual(Object.keys(rowCenters), gameCategories);
  for (const center of Object.values(rowCenters)) assert.ok(center > 46 && center < 554);
  const url = endpoint + 'preview.png?tag=2026-04-06&von=taler&streak=11&taler=';
  const exact = await readPreviewPixels(url + '1.0&tier=5');
  const late = await readPreviewPixels(url + '3.0&tier=5');
  const missed = await readPreviewPixels(url + '3.999999&tier=5');
  const diamond = await readPreviewPixels(url + '3.999999&tier=4');
  const countChanges = (a, b, x, y, width, height) => {
    let changes = 0;
    for (let i = x; i < x + width; i++) {
      for (let j = y; j < y + height; j++) if (a(i, j).join() !== b(i, j).join()) changes++;
    }
    return changes;
  };
  assert.ok(countChanges(exact, late, 818, rowCenters.taler - 38, 300, 34) > 40);
  assert.ok(countChanges(late, missed, 818, rowCenters.taler - 4, 300, 40) > 1000);
  assert.ok(countChanges(missed, diamond, 100, 134, 320, 236) > 10000);
});
