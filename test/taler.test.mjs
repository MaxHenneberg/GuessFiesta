import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { categories, categoryIds, listings, detailPrice, shop, uniqueItems } from '../scripts/crawl-taler.mjs';
import { readAmount, restoreBets, talerPuzzle } from '../src/taler.js';
import { dayLink, readDay } from '../src/day-result.js';

const snapshot = JSON.parse(await readFile(new URL('../data/taler.json', import.meta.url), 'utf8'));

test('only non-promotional category trees contribute listings, regardless of menu order', () => {
  const link = (id, name) => '<a href="' + shop + '/category/items/' + id + '">' + name + '</a>';
  const menu = '<a href="' + shop + '">Start</a>' + link('1423-1431', 'Pakete') +
    link('1917', 'Item des Tages') + link('1904', 'Flash Sale') + link('1900', 'Angebot der Woche') +
    link('1423', 'Besondere Angebote') + link('1423-1427', 'Meistverkaufte Items') +
    link('1423-1971', 'Besondere Angebote - Dienstag') + link('1900-200-20', 'Tiefer') +
    link('1904-42', 'Blitz') + link('1917-12', 'Tagesangebot') + link('19004', 'Services') +
    link('1447', 'Aussehen') + link('1447-1459', 'Kopf');
  const pages = categories(menu);
  assert.deepEqual([...pages.values()], ['Services', 'Aussehen', 'Kopf']);
  assert.deepEqual(categoryIds(pages, shop + '/category/items/1447'), new Set(['1447', '1459']));
  assert.throws(() => categories(link('1423', 'Besondere Angebote') + link('1423-1431', 'Pakete')));
});

test('crawl includes parents and nested categories, joins repeated listings and reads the crossed out price', () => {
  const links = categories('<a href="' + shop + '/category/items/11">Alle</a><a href="' + shop + '/category/items/11-22">Hüte &amp; Helme</a>');
  assert.deepEqual([...links.values()], ['Alle', 'Hüte & Helme']);
  const html = '<div id="accordion"><ul><li id="item__45"><div class="imgwrap"><img src="pic.jpg"><div class="stoerer perc">30%</div></div>' +
    '<div class="itemtitle">Hut (30 Tage)</div><div class="moneybox"><a href="' + shop + '/article/hut/45">5880<img src="/itemshop_taler.png"></a></div></li></ul></div>';
  const [row] = listings(html, 'Alle');
  const allowed = new Set(['1447', '1459']);
  assert.deepEqual(listings(html.replace('item__45', 'item_1431_45'), 'Aussehen', allowed), []);
  assert.equal(listings(html.replace('item__45', 'item_1459_45'), 'Aussehen', allowed)[0].id, 45);
  const [item] = uniqueItems([row, { ...row, category: 'Hüte', sale: false }]);
  assert.equal(item.category, 'Hüte');
  assert.equal(item.sale, true);
  assert.throws(() => uniqueItems([row, { ...row, price: 250 }]));
  const detail = '<div id="article_45"><span class="linethrough">8400</span><span class="normalprice">5880</span></div>';
  assert.equal(detailPrice(detail, item), 8400);
  assert.equal(detailPrice(detail, { ...item, sale: false }), 8400);
  assert.throws(() => detailPrice(detail, { ...item, price: 5700 }));
  assert.throws(() => listings(html.replace('itemshop_taler', 'euro'), 'Alle'));
  assert.throws(() => listings('<div id="accordion"><span class="pages">2</span></div>', 'Alle'));
});

test('lucky boxes without an explicit pre-discount price are excluded', () => {
  const box = { id: 8, price: 1799, url: shop + '/articlebox/8' };
  const page = '<div id="priceDefault"><div class="price new"><span>1799</span> Fiesta Taler</div></div>';
  assert.equal(detailPrice(page, box), 1799);
  assert.equal(detailPrice(page, { ...box, sale: true }), null);
});

test('complete snapshot has unique records and a deterministic daily item', () => {
  const { counts, items, missingOriginalPrice } = snapshot;
  assert.equal(Object.keys(counts).length, 39);
  for (const key of ['Start', 'Item des Tages', 'Flash Sale', 'Angebot der Woche', 'Besondere Angebote',
    'Meistverkaufte Items', 'Pakete', 'Besondere Angebote - Dienstag']) {
    assert.ok(!Object.hasOwn(counts, key));
  }
  assert.ok([...items, ...missingOriginalPrice].every(item => counts[item.category] > 0));
  assert.ok(Object.values(counts).reduce((a, b) => a + b) >= items.length + missingOriginalPrice.length);
  assert.equal(new Set([...items, ...missingOriginalPrice].map(row => row.id)).size, items.length + missingOriginalPrice.length);
  const { answer } = talerPuzzle(snapshot, snapshot.asOf);
  assert.equal(talerPuzzle(snapshot, snapshot.asOf).answer, answer);
  assert.throws(() => talerPuzzle({ ...snapshot, items: [answer, answer] }, snapshot.asOf));
});

test('validate whole amounts and keep the first All-In as the final bet', () => {
  for (const n of ['1', '123456', '1.999', '999.999']) assert.equal(readAmount(n), Number(n.replace('.', '')));
  for (const n of ['', '0', '-1', '+42', '1e4', '3.2', '1,5', '1000000']) assert.equal(readAmount(n), null);
  const bet = { id: 1, amount: 1500, allIn: false };
  const last = { ...bet, amount: 1800, allIn: true };
  assert.deepEqual(restoreBets([bet, last, bet], { id: 1 }), [bet, last]);
  assert.deepEqual(restoreBets([bet, bet, bet], { id: 1 }), [bet, bet]);
  assert.deepEqual(restoreBets([bet], { id: 2 }), []);
});

test('Taler results use the configured Worker, share only stage and absolute distance and support offline builds', () => {
  const date = '2026-12-29';
  const base = 'https://test.example/previews/pr-123/';
  const rounds = new Map([['npc', { distances: [0, 0, 1] }], ['taler', { stage: 2, difference: 13 }]]);
  const link = dayLink(base, date, 'taler', rounds, 'https://worker.test/', { current: 3, tier: 5 });
  assert.ok(link.startsWith('https://worker.test/?p=123&tag='));
  const day = readDay(new URL(link), 'tag');
  const fallback = dayLink(base, date, 'taler', rounds, '', { current: 3, tier: 5 });
  assert.ok(fallback.startsWith(base + 'ergebnis/tag.html?'));
  assert.deepEqual(readDay(new URL(fallback), 'tag'), day);
  assert.deepEqual(day.results.get('taler'), rounds.get('taler'));
  assert.equal(day.tier, 5);
  for (const bad of ['0.13', '4.13', '1.-1', '1.1000000', '2.13&taler=3.0']) {
    assert.equal(readDay(new URL(link.replace('2.13', bad)), 'tag'), null);
  }
});
