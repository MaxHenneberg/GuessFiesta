import { expect, test } from '@playwright/test';
import { dayCardRevision, gameCategories } from '../src/day-result.js';
import { rowCenters } from '../worker/day-art.js';
import worker from '../worker/index.js';

const date = '2026-12-17';
const service = new URL(process.env.RESULT_SHARE_ENDPOINT || 'https://result.example.test/');
const bot = { 'User-Agent': 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)' };

async function copy(page, source, full) {
  await page.getByRole('button', { name: 'Discord-Link kopieren' }).click();
  await expect(page.locator('#share-status')).toHaveText('Discord-Link kopiert.');
  const link = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  expect(link.origin + link.pathname).toBe(service.href);
  expect(link.href).toBe(await page.locator('#share-preview').getAttribute('href'));
  expect(link.searchParams.get('p')).toBe('1');
  expect(link.searchParams.get('card')).toBe(dayCardRevision);
  expect(link.searchParams.get('von')).toBe(source);
  expect(link.searchParams.get('tag')).toBe(date);
  expect(link.searchParams.get('streak')).toBe('2');
  expect(link.searchParams.get('tier')).toBe(full ? '5' : '1');
  expect(link.searchParams.get('taler')).toBe('2.1234');
  const keys = full ? gameCategories : ['taler'];
  expect([...link.searchParams.keys()].sort()).toEqual(['p', 'tag', 'von', ...keys, 'card', 'streak', 'tier'].sort());
  return link;
}

async function preview(page, link, full, send) {
  const response = await send(new Request(link, { headers: bot }));
  expect(response.status).toBe(200);
  const html = await response.text();
  expect(html).not.toContain('http-equiv="refresh"');
  const meta = await page.evaluate(html => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return Object.fromEntries([...doc.querySelectorAll('meta[property]')].map(el => [el.getAttribute('property'), el.content]));
  }, html);
  expect(meta['og:title']).toBe('GuessFiesta · 2 Tage in Serie · ' + (full ? 'Amethyst' : 'Feuer'));
  const description = full ? 'Monster 1/6 · Gebiete nicht gelöst · NPCs 0 Schritte · Skill 1/6'
    : 'Monster nicht geteilt · Gebiete nicht geteilt · NPCs nicht geteilt · Skill nicht geteilt';
  expect(meta['og:description']).toBe(description + ' · Taler All-In in Runde 2, 1.234 Taler Abstand');
  expect(meta['og:image:alt']).toContain(meta['og:description']);
  const image = new URL(meta['og:image']);
  expect(image.origin + image.pathname).toBe(service.origin + '/preview.png');
  const expected = new URLSearchParams(link.search);
  expected.delete('p');
  expect([...image.searchParams].sort()).toEqual([...expected].sort());
  const png = await send(new Request(image, { headers: bot }));
  expect(png.status).toBe(200);
  expect(png.headers.get('content-type')).toMatch(/^image\/png/);
  const player = await send(new Request(link, { headers: { 'User-Agent': 'Mozilla/5.0' } }));
  expect(player.status).toBe(200);
  const target = new URL((await player.text()).match(/content="0;url=([^"]+)"/)[1].replaceAll('&amp;', '&'));
  expect(target.origin + target.pathname).toBe('https://maxhenneberg.github.io/GuessFiesta/previews/pr-1/ergebnis/tag.html');
  expected.delete('card');
  expect([...target.searchParams].sort()).toEqual([...expected].sort());
  return Buffer.from(await png.arrayBuffer()).toString('base64');
}

async function checkCard(page, link, full, live) {
  const local = await preview(page, link, full, request => worker.fetch(request));
  const deployed = live ? await preview(page, link, full, request =>
    fetch(request, { redirect: 'error', signal: AbortSignal.timeout(10000) })) : null;
  // Compare decoded pixels, not compressed bytes. A generic logo is also a valid PNG.
  const card = await page.evaluate(async ({ local, deployed, centers }) => {
    async function decode(data) {
      const png = new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type: 'image/png' });
      const image = await createImageBitmap(png);
      if (image.width !== 1200 || image.height !== 600) throw new Error('Expected a 1200×600 Discord card');
      const ctx = new OffscreenCanvas(1200, 600).getContext('2d');
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0, 0, 1200, 600).data;
    }
    const pixels = await decode(local);
    if (deployed) {
      const actual = await decode(deployed);
      if (!pixels.every((value, i) => value === actual[i])) throw new Error('The public Discord card differs from the tested Worker');
    }
    return Object.fromEntries(Object.entries(centers).map(([key, center]) => {
      const colors = new Set();
      for (let y = center - 40; y < center + 40; y++) {
        for (let x = 818; x < 1118; x++) {
          const i = 4 * (1200 * y + x);
          colors.add(pixels[i] * 65536 + pixels[i + 1] * 256 + pixels[i + 2]);
        }
      }
      return [key, [...colors]];
    }));
  }, { local, deployed, centers: rowCenters });
  expect(Object.keys(card)).toEqual(gameCategories);
  expect(card.taler).toEqual(expect.arrayContaining([0xffdf57, 0xa7eaff]));
  const scores = { monster: 0x7ce0a9, gebiete: 0xff97a8, npc: 0xa7eaff, skill: 0x7ce0a9 };
  for (const [key, color] of Object.entries(scores)) expect(card[key]).toContain(full ? color : 0xb2c2e6);
}

test('copied Discord links render Taler alone and all games, including the deployed card on Pages builds', async ({ page }, testInfo) => {
  const live = process.env.VERIFY_DISCORD_PREVIEW === 'true' && testInfo.project.name === 'desktop';
  if (live) {
    expect(process.env.RESULT_SHARE_ENDPOINT).toBeTruthy();
    test.setTimeout(90000);
  }
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.clock.setFixedTime(new Date(date + 'T12:00Z'));
  await page.route('https://**', route => route.abort());
  if (!process.env.RESULT_SHARE_ENDPOINT) {
    await page.route('**/src/result-config.js', route => route.fulfill({
      contentType: 'text/javascript', body: 'export const shareEndpoint = "' + service.href + '";',
    }));
  }
  await page.goto('./?kategorie=taler');
  expect(await page.locator('nav.categories a').evaluateAll(tabs => tabs.map(tab => tab.id))).toEqual(gameCategories);
  const price = await page.evaluate(async date => {
    const { roundKey, loadPuzzle } = await import('./src/round.js');
    localStorage.setItem(roundKey('streak', '2026-12-16'), '1');
    return (await loadPuzzle('taler', date)).answer.price;
  }, date);
  await page.reload();
  await page.locator('#taler-input').fill('500');
  await page.locator('#taler-next').click();
  await page.locator('#taler-input').fill(String(price + 1234));
  await page.locator('#taler-all-in').click();
  await checkCard(page, await copy(page, 'taler', false), false, live);

  await page.evaluate(async date => {
    const { roundKey, loadPuzzle } = await import('./src/round.js');
    const { rounds } = await loadPuzzle('npc', date);
    const placements = rounds.map(({ name, city, targets }) => ({ name, city, cell: targets[0], advanced: true }));
    localStorage.setItem(roundKey('npc', date), JSON.stringify(placements));
    for (const key of ['monster', 'gebiete', 'skill']) {
      const { entries, answer } = await loadPuzzle(key, date);
      const guesses = key === 'gebiete' ? entries.filter(e => e.id !== answer.id).slice(0, 6).map(e => e.id) : [answer.id];
      localStorage.setItem(roundKey(key, date), JSON.stringify(guesses));
    }
  }, date);
  for (const key of gameCategories) {
    await page.goto('./?kategorie=' + key);
    const link = await copy(page, key, true);
    // Test forwarding from every tab locally, and a mixed link with a different source on the live service.
    await checkCard(page, link, true, live && key === 'monster');
  }
});
