import { expect, test } from '@playwright/test';

const url = './?kategorie=npc';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T12:00:00Z'));
  await page.route('https://{static.wikia.nocookie.net,corefiesta.to}/**', route =>
    route.fulfill({ path: './favicon.png', contentType: 'image/png' }));
});

test('three placements reveal each distance and persist the sum across visits', async ({ page }) => {
  await page.goto(url);
  const grid = page.locator('#npc-grid');
  const cell = label => grid.getByRole('button', { name: label, exact: true });
  const next = page.locator('#npc-next');
  const feedback = page.locator('#npc-feedback');
  await expect(page.locator('#npc-round')).toHaveText('Runde 1 von 3');
  await expect(page.locator('#npc-name')).toHaveText('Yubin');
  await expect(page.locator('#npc-city')).toHaveText('Valtara');
  await expect(page.locator('#npc-portrait img')).toHaveAttribute('src', /NPCGildenmeister.png/);
  await expect(grid.locator('img')).toHaveCount(0);
  await expect(page.locator('#npc-sketch')).toBeVisible();
  await expect(page.locator('.intro h1')).toHaveText('Die NPCs des Tages');
  await expect(page.locator('.intro time')).toHaveAttribute('datetime', '2026-12-17');
  await expect(page.locator('.play-heading:visible')).toHaveText('Dein Tipp');
  await expect(page.locator('#attempt-count')).toHaveText('0 / 3');
  await expect(page.locator('#empty-board')).toBeVisible();
  await expect(page.locator('#description')).toContainText('sofort');
  await expect(page.getByRole('button', { name: 'Tipp abgeben' })).toHaveCount(0);
  await expect(grid.locator('.npc-target')).toHaveCount(0);
  await cell('A0').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await expect(cell('B1')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(feedback).toBeFocused();
  await expect(page.locator('#attempt-count')).toHaveText('1 / 3');
  await expect(page.locator('#empty-board')).toBeHidden();
  await expect(cell('B1')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Tab');
  await expect(next).toBeFocused();
  await expect(feedback).toHaveText('Tipp B1 · Ziel G8 · 12 Schritte');
  await expect(grid.locator('img')).toHaveAttribute('src', /Valtara_Map.png/);
  await expect(page.locator('#npc-sketch')).toBeHidden();
  await expect(grid.locator('button:enabled')).toHaveCount(0);
  await page.reload();
  await expect(feedback).toContainText('12 Schritte');
  await next.click();
  await page.reload();
  await expect(page.locator('#npc-round')).toHaveText('Runde 2 von 3');
  await expect(page.locator('#npc-portrait img')).toHaveAttribute('src', /Lagerverwalter_Kyle.png/);
  await expect(grid.locator('img')).toHaveAttribute('src', /eld\.webp$/);
  await cell('F4').press('Enter');
  await expect(feedback).toHaveText('Tipp F4 · Ziel F5 · 1 Schritt');
  await next.click();
  await expect(page.locator('#npc-name')).toHaveText('Item-Händlerin Loussier');
  await cell('F6').dblclick();
  await expect(feedback).toHaveText('Tipp F6 · Ziel F5 / F6 · 0 Schritte');
  await expect(grid.locator('.npc-target')).toHaveCount(2);
  await expect(page.locator('#npc-results li')).toHaveCount(3);
  await expect(page.locator('#npc-total')).toHaveText('Ergebnis: 13 Schritte');
  await page.locator('#monster').click();
  await expect(page.locator('#npc')).toContainText('Beendet');
  await expect(page.locator('#attempt-count')).toHaveText('0 / 6');
  await page.locator('#npc').click();
  await expect(page.locator('#npc-total')).toHaveText('Ergebnis: 13 Schritte');
  await expect(next).toBeHidden();
  await expect(page.locator('#attempt-count')).toHaveText('3 / 3');
  await expect(grid.locator('button:enabled')).toHaveCount(0);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect((await cell('A0').boundingBox()).width).toBeGreaterThanOrEqual(24);
  }
});

test('five clicks or taps finish all three rounds', async ({ page, isMobile }) => {
  await page.goto(url);
  const grid = page.locator('#npc-grid');
  await expect(grid).toBeInViewport({ ratio: 1 });
  const click = locator => isMobile ? locator.tap() : locator.click();
  const next = page.locator('#npc-next');
  for (const [index, cell] of ['G8', 'F5', 'F6'].entries()) {
    await click(grid.locator('[data-cell="' + cell + '"]'));
    await expect(grid.locator('button:enabled')).toHaveCount(0);
    await expect(page.locator('#npc-results li')).toHaveCount(index + 1);
    if (index < 2) {
      await expect(next).toBeInViewport({ ratio: 1 });
      await click(next);
      await expect(page.locator('#npc-name')).toBeFocused();
    }
  }
  await expect(page.locator('#npc-total')).toHaveText('Ergebnis: 0 Schritte · Perfekt!');
  await expect(page.locator('#share-result')).toBeVisible();
  await expect(next).toBeHidden();
});

test('long NPC names and the whole grid fit across breakpoints', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-04-08T12:00:00Z'));
  await page.goto(url);
  const name = page.locator('#npc-name');
  await expect(name).toHaveText('Informationsschild von Roumenus');
  for (const [width, height] of [[320, 568], [768, 900], [1280, 720], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    const text = await name.boundingBox();
    const grid = await page.locator('#npc-grid').boundingBox();
    expect(text.x + text.width <= grid.x || text.y + text.height <= grid.y).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (width >= 768) await expect(page.locator('#npc-grid')).toBeInViewport({ ratio: 1 });
  }
});

test('only marker-free maps are requested before a guess in all six cities', async ({ page }) => {
  const wikiMaps = [];
  page.on('request', request => {
    if (request.url().includes('_Map.png')) wikiMaps.push(request.url());
  });
  for (const [day, cities] of [
    ['2026-12-17', { Valtara: null, Elderine: 'eld', Adelia: 'adl' }],
    ['2027-01-01', { Uruga: 'urg', Bera: 'bera', Roumen: 'rou' }],
  ]) {
    await page.clock.setFixedTime(new Date(day + 'T12:00:00Z'));
    await page.goto(url);
    for (const [city, file] of Object.entries(cities)) {
      await expect(page.locator('#npc-city')).toHaveText(city);
      const map = page.locator('#npc-grid img');
      if (file) {
        await expect(map).toHaveAttribute('src', 'https://corefiesta.to/Database/img/a7af8c4c16e9/map/' + file + '.webp');
        await expect(map).toBeVisible();
      } else {
        await expect(map).toHaveCount(0);
        await expect(page.locator('.npc-map.valtara')).toBeVisible();
      }
      expect(wikiMaps).toHaveLength(0);
      await page.locator('[data-cell="G8"]').click();
      if (!file) {
        await expect.poll(() => wikiMaps.length).toBe(1);
        expect(wikiMaps.pop()).toContain('Valtara_Map.png');
      }
      if (await page.locator('#npc-next').isVisible()) await page.locator('#npc-next').click();
    }
    expect(wikiMaps).toHaveLength(0);
  }
});

test('a perfect game is possible on the labeled grid when the CDN is down', async ({ page }) => {
  await page.route('https://{static.wikia.nocookie.net,corefiesta.to}/**', route => route.abort());
  await page.goto(url);
  await expect(page.locator('#npc-portrait .image-placeholder')).toBeVisible();
  for (const guess of ['G8', 'F5', 'F5']) {
    await page.locator('[data-cell="' + guess + '"]').click();
    await expect(page.locator('#npc-feedback')).toContainText('0 Schritte');
    if (await page.locator('#npc-next').isVisible()) await page.locator('#npc-next').click();
  }
  await expect(page.locator('#npc-total')).toHaveText('Ergebnis: 0 Schritte · Perfekt!');
});

test('missing NPC data leaves other categories available', async ({ page }) => {
  await page.route('**/data/npc.csv', route => route.fulfill({ status: 503 }));
  await page.goto(url);
  await expect(page.locator('#npc-loading')).toContainText('NPC-Daten konnten nicht geladen werden');
  await expect(page.locator('#npc-play')).toBeHidden();
  await page.locator('#gebiete').click();
  await expect(page.getByPlaceholder('Gebietsname')).toBeEnabled();
});
