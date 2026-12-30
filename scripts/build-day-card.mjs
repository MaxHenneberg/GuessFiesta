import { readFile, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import { gameCategories as categories, categoryLabel } from '../src/day-result.js';

// Bake the artwork and type into an indexed sprite sheet. No font downloads,
// canvas or external image services are required at request time.
const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const flames = (await read('index.html')).match(/<defs>[\s\S]*?<\/defs>/)[0];
const icons = await Promise.all(categories.map(async key =>
  (await read('src/' + key + '.svg'))
    .replace(/<style id="motion">[\s\S]*?<\/style>/, '')));
const logo = await readFile(new URL('../favicon.png', import.meta.url), 'base64');
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined });
const page = await browser.newPage();
const { palette, sprites, data, centers } = await page.evaluate(async ({ icons, labels, logo, flames }) => {
  const ctx = new OffscreenCanvas(1200, 600).getContext('2d', { willReadFrequently: true });
  const surface = '#101933';
  const row = '#1b2b55';
  const gold = '#ffdf57';
  const white = '#fffaff';
  const sprites = {};
  const pixels = [];
  function box(x, y, w, h, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }
  function text(value, x, y, size, color, align = 'center') {
    ctx.fillStyle = color;
    ctx.font = 'bold ' + size + 'px Arial, sans-serif';
    ctx.textAlign = align;
    ctx.fillText(value, x, y);
  }
  async function image(src, ...args) {
    const img = new Image();
    img.src = src.startsWith('<svg') ? 'data:image/svg+xml,' + encodeURIComponent(src) : src;
    await img.decode();
    ctx.drawImage(img, ...args);
  }
  function save(key, w, h) {
    sprites[key] = [pixels.length, w, h];
    for (const color of new Uint32Array(ctx.getImageData(0, 0, w, h).data.buffer)) pixels.push(color);
  }

  box(0, 0, 1200, 600, 0, '#080e27');
  box(20, 20, 1160, 560, 34, '#beac78');
  box(23, 23, 1154, 554, 31, surface);
  await image('data:image/png;base64,' + logo, 67, 55, 80, 80);
  text('GuessFiesta', 156, 111, 48, gold, 'left');
  const centers = [];
  for (const [i, icon] of icons.entries()) {
    const y = 44 + i * 105;
    if (y + 92 > 570) throw new Error('Adjust the Discord card layout to fit all categories.');
    centers.push(y + 46);
    box(485, y, 657, 92, 18, row);
    await image(icon, 496, y + 5, 96, 82);
    text(labels[i], 604, y + 60, 42, white, 'left');
  }
  save('card', 1200, 600);
  for (let tier = 1; tier <= icons.length; tier++) {
    box(0, 0, 320, 236, 0, surface);
    ctx.shadowColor = ['', '#ff601d88', '#ffcf2188', '#28ff9888', '#30baff88', '#cb60ff99'][tier];
    ctx.shadowBlur = 35;
    await image('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 40">' + flames +
      '<use href="#flame-' + tier + '"/></svg>', 80, 18, 160, 200);
    ctx.shadowBlur = 0;
    save('flame' + tier, 320, 236);
  }
  for (let n = 0; n < 10; n++) {
    box(0, 0, 72, 104, 0, surface);
    text(n, 36, 96, 126, gold);
    save('count' + n, 72, 104);
    box(0, 0, 27, 44, 0, row);
    text(n, 13, 39, 46, '#a7eaff');
    save('step' + n, 27, 44);
  }
  for (const singular of [true, false]) {
    box(0, 0, 360, 60, 0, surface);
    text(singular ? 'Tag in Serie' : 'Tage in Serie', 180, 44, 44, white);
    save(singular ? 'day' : 'days', 360, 60);
    box(0, 0, 200, 44, 0, row);
    text(singular ? 'Schritt' : 'Schritte', 0, 39, 46, '#a7eaff', 'left');
    save(singular ? 'single' : 'plural', singular ? 150 : 180, 44);
  }
  for (let n = 1; n <= 6; n++) {
    box(0, 0, 300, 58, 0, row);
    text(n + '/6', 298, 49, 56, '#7ce0a9', 'right');
    save('win' + n, 300, 58);
  }
  for (const failed of [true, false]) {
    box(0, 0, 300, 58, 0, row);
    text(failed ? 'Nicht gelöst' : 'Nicht geteilt', 298, 43, 40, failed ? '#ff97a8' : '#b2c2e6', 'right');
    save(failed ? 'loss' : 'missing', 300, 58);
  }

  for (let stage = 1; stage <= 3; stage++) {
    box(0, 0, 300, 34, 0, row);
    text('All-In · Runde ' + stage, 298, 26, 28, gold, 'right');
    save('allIn' + stage, 300, 34);
  }
  box(0, 0, 300, 40, 0, row);
  text('Volltreffer!', 298, 32, 36, '#7ce0a9', 'right');
  save('exact', 300, 40);
  box(0, 0, 144, 40, 0, row);
  text('Abstand', 0, 32, 34, '#a7eaff', 'left');
  save('distance', 144, 40);
  for (const digit of '0123456789.') {
    const width = digit === '.' ? 10 : 20;
    box(0, 0, width, 40, 0, row);
    text(digit, width / 2, 32, 34, '#a7eaff');
    save('amount' + digit, width, 40);
  }

  // Favor common colors, mapping nearby shades to the same palette entry.
  const counts = new Map();
  for (const color of pixels) counts.set(color, (counts.get(color) || 0) + 1);
  const rgb = color => [color & 255, (color >>> 8) & 255, (color >>> 16) & 255];
  const colors = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a));
  const palette = [];
  const indices = new Map();
  for (const color of colors) {
    const [r, g, b] = rgb(color);
    let best = Infinity;
    palette.forEach(([red, green, blue], i) => {
      const delta = (r - red) ** 2 + (g - green) ** 2 + (b - blue) ** 2;
      if (delta < best) {
        indices.set(color, i);
        best = delta;
      }
    });
    if (best > 7 ** 2 && palette.length < 256) indices.set(color, palette.push([r, g, b]) - 1);
  }
  return { palette, sprites, data: pixels.map(pixel => indices.get(pixel)), centers };
}, { icons, labels: categories.map(categoryLabel), logo, flames }).finally(() => browser.close());

await writeFile(new URL('../worker/day-art.js', import.meta.url), [
  '// Generated by scripts/build-day-card.mjs.',
  'export const rowCenters = ' + JSON.stringify(Object.fromEntries(categories.map((key, i) => [key, centers[i]]))) + ';',
  'export const palette = ' + JSON.stringify(palette) + ';',
  'export const sprites = ' + JSON.stringify(sprites) + ';',
  "export const sheet = '" + deflateSync(Buffer.from(data)).toString('base64') + "';\n",
].join('\n'));
