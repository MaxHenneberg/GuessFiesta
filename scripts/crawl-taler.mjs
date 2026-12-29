import { parse } from 'parse5';
import { writeFile } from 'node:fs/promises';
import { dayKey } from '../src/monster.js';
import { talerPuzzle } from '../src/taler.js';
import { setTimeout as pause } from 'node:timers/promises';

export const shop = 'https://de.gamigo.com/fiestaonline/de/itemshop';

function* descendants(node) {
  for (const child of node?.childNodes ?? []) {
    yield child;
    yield* descendants(child);
  }
}

const attr = (node, key) => node?.attrs?.find(a => a.name === key)?.value ?? '';
const text = node => [...descendants(node)].map(child => child.value ?? '').join('').trim().replace(/\s+/g, ' ');
const inClass = (node, name) => descendants(node).find(child => attr(child, 'class').split(/\s+/).includes(name));

export function categories(html) {
  const links = new Map();
  for (const node of descendants(parse(html))) {
    const href = attr(node, 'href');
    if (href.startsWith(shop + '/category/') && /\/\d+(-\d+)?$/.test(href)) links.set(href, text(node));
  }
  if (!links.size) throw new Error('No categories found');
  return links;
}

export function listings(html, category) {
  const main = descendants(parse(html)).find(node => attr(node, 'id') === 'accordion');
  if (!main) throw new Error('Missing shop content in ' + category);
  const items = [];
  for (const row of descendants(main)) {
    if (attr(row, 'class').split(/\s+/).includes('pages')) throw new Error('Check pagination for ' + category);
    if (row.tagName !== 'li' || !attr(row, 'id').startsWith('item_')) continue;
    const id = Number(attr(row, 'id').split('_').at(-1));
    const name = text(inClass(row, 'itemtitle'));
    const image = attr(descendants(inClass(row, 'imgwrap')).find(n => n.tagName === 'img'), 'src');
    const money = inClass(row, 'moneybox');
    const price = Number(text(money));
    if (!id || !name || !image || !Number.isSafeInteger(price) || price <= 0 ||
        !descendants(money).some(n => attr(n, 'src').endsWith('/itemshop_taler.png'))) {
      throw new Error('Check listing ' + JSON.stringify({ category, id, name, image, price }));
    }
    const url = attr(descendants(money).find(n => n.tagName === 'a'), 'href');
    if (!url.startsWith(shop + '/article') || !url.endsWith('/' + id)) throw new Error('Check detail page for ' + id);
    items.push({ id, category, name, image, price, url, sale: Boolean(inClass(row, 'perc')) });
  }
  return items;
}

export function detailPrice(html, row) {
  const document = parse(html);
  const box = row.url.startsWith(shop + '/articlebox/');
  const panel = descendants(document).find(n => attr(n, 'id') === (box ? 'priceDefault' : 'article_' + row.id));
  const original = inClass(panel, 'linethrough');
  const current = box ? text(inClass(panel, 'price')).match(/^(\d+) Fiesta Taler$/)?.[1] : text(inClass(panel, 'normalprice'));
  const price = Number(original ? text(original) : current);
  if (Number(current) !== row.price ||
      !Number.isSafeInteger(price) || price < row.price) throw new Error('Check original price for ' + row.url);
  // Discounted lucky boxes may publish only their reduced price. Never guess the original.
  if (row.sale && !original) return null;
  return price;
}

export function uniqueItems(rows) {
  const unique = new Map();
  for (const row of rows) {
    const old = unique.get(row.id);
    if (old && (old.name !== row.name || old.price !== row.price || old.image !== row.image)) {
      throw new Error('Inconsistent article ' + row.id);
    }
    // The menu lists special offers and parent groups before specific subcategories.
    unique.set(row.id, { ...row, sale: Boolean(row.sale || old?.sale) });
  }
  return [...unique.values()].sort((a, b) => a.id - b.id);
}

async function download(url) {
  for (let attempt = 0; ; attempt++) {
    await pause(attempt ? 3000 * attempt : 250);
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error(url + ' returned ' + response.status);
      return await response.text();
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
}

if (import.meta.main) {
  const asOf = dayKey();
  const pages = categories(await download(shop));
  const rows = [];
  const counts = {};
  for (const [url, category] of pages) {
    const items = listings(await download(url), category);
    console.log(category, items.length);
    counts[category] = items.length;
    rows.push(...items);
  }
  const unique = uniqueItems(rows);
  const items = [];
  const missingOriginalPrice = [];
  let discounts = 0;
  for (const row of unique) {
    const { id, category, name, image } = row;
    const price = detailPrice(await download(row.url), row);
    if (price === null) {
      missingOriginalPrice.push({ id, category, name });
      continue;
    }
    if (price > row.price) discounts++;
    items.push({ id, category, name, image, price });
    if (items.length % 50 === 0) console.log(items.length, '/', unique.length);
  }
  const snapshot = { asOf, counts, discounts, missingOriginalPrice, items };
  talerPuzzle(snapshot, asOf);
  await writeFile(new URL('../data/taler.json', import.meta.url), JSON.stringify(snapshot, null, 2) + '\n');
  console.log(rows.length, 'listings,', items.length, 'items,', discounts, 'sales,', missingOriginalPrice.length, 'excluded');
}
