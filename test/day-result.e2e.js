import { expect, test } from '@playwright/test';
import worker from '../worker/index.js';

test('Discord copies the restored series and opening it never substitutes the viewer’s own streak', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-04-06T12:00Z'));
  await page.route('https://**', route => route.abort());
  await page.route('**/src/result-config.js', route =>
    route.fulfill({ contentType: 'text/javascript', body: 'export const shareEndpoint = "https://result.example.test/";' }));
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async value => { window.copiedShare = value; } },
  }));
  await page.goto('./?kategorie=skill');
  await page.evaluate(async () => {
    const { roundKey, loadPuzzle } = await import('./src/round.js');
    for (const [category, date] of [['monster', '2026-04-05'], ['skill', '2026-04-06']]) {
      const { answer } = await loadPuzzle(category, date);
      localStorage.setItem(roundKey(category, date), JSON.stringify([answer.id]));
    }
  });
  let release;
  const history = new Promise(resolve => { release = resolve; });
  await page.route('**/data/monster.csv', async route => { await history; await route.continue(); });
  await page.reload();
  await expect(page.locator('#win')).toBeVisible();
  await expect(page.locator('#share-result')).toBeHidden();
  release();
  await page.locator('#copy-discord').click();
  const link = await page.evaluate(() => window.copiedShare);
  expect(new URL(link).searchParams.get('streak')).toBe('2');
  const html = await worker.fetch(new Request(link)).text();
  const target = new URL(html.match(/content="0;url=([^"]+)"/)[1].replaceAll('&amp;', '&'));
  expect(target.pathname).toBe('/GuessFiesta/previews/pr-1/ergebnis/skill.html');
  await page.evaluate(() => localStorage.removeItem('guessfiesta:v1/previews/pr-1:streak:2026-04-05'));
  await page.goto(target.pathname + target.search);
  await page.reload();
  await expect(page.locator('#result-streak strong')).toHaveText('2 Tage in Serie');
  await expect(page.locator('.result-table thead th').nth(2)).toHaveText('Zielart');
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(target.pathname + target.search.replace('streak=2', 'streak=99999'));
  await expect(page.locator('#result-streak strong')).toHaveText('99999 Tage in Serie');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('the shared snapshot follows completed rounds across tabs and protects each category separately', async ({ page }) => {
  const date = '2026-12-17';
  await page.clock.setFixedTime(new Date(date + 'T12:00:00Z'));
  await page.route('https://**', route => route.abort());
  await page.route('**/src/result-config.js', route =>
    route.fulfill({ contentType: 'text/javascript', body: 'export const shareEndpoint = "";' }));
  await page.goto('./?kategorie=npc');
  for (const cell of ['G8', 'F4', 'F6']) {
    await page.locator('[data-cell="' + cell + '"]').click();
    await page.locator('#npc-submit').click();
    if (cell !== 'F6') {
      await expect(page.locator('#share-result')).toBeHidden();
      await page.locator('#npc-next').click();
    }
  }
  const link = page.locator('#share-preview');
  await expect(link).toHaveAttribute('href', /von=npc&npc=0.1.0&streak=1&tier=1$/);
  const first = await link.getAttribute('href');
  const other = await page.context().newPage();
  await other.goto(first);
  await expect(other.locator('#result-streak strong')).toHaveText('1 Tag in Serie');
  await expect(other.locator('#result-streak span')).toHaveText('Flammenstufe Feuer');
  await expect(other.locator('summary')).toHaveCount(1);
  await expect(other.getByText('Nicht geteilt')).toHaveCount(3);
  const answer = await other.evaluate(async date => {
    const { loadPuzzle, roundKey } = await import('../src/round.js');
    for (const key of ['monster', 'gebiete', 'skill']) {
      const puzzle = await loadPuzzle(key, date);
      const misses = puzzle.entries.filter(x => x.id !== puzzle.answer.id).slice(0, 6).map(x => x.id);
      const guesses = key === 'gebiete' ? misses : [puzzle.answer.id];
      localStorage.setItem(roundKey(key, date), JSON.stringify(guesses));
    }
    return (await loadPuzzle('monster', date)).answer.name;
  }, date);
  await expect(link).toHaveText('Tagesübersicht ansehen (4 Kategorien)');
  const url = await link.getAttribute('href');
  expect(new URL(await page.locator('#share-twitter').getAttribute('href')).searchParams.get('url')).toBe(url);
  expect(await page.locator('#share-fallback-link').inputValue()).toBe(url);
  await other.reload();
  await expect(other.locator('#result-streak')).toHaveAttribute('data-tier', '1');
  await expect(other.locator('summary')).toHaveCount(1);
  await other.evaluate(() => {
    for (const key of Object.keys(localStorage)) if (!key.includes(':monster:')) localStorage.removeItem(key);
  });
  await other.goto(url);
  await expect(other.locator('#result-streak')).toHaveAttribute('data-tier', '4');
  await expect(other.locator('#result-streak span')).toHaveText('Flammenstufe Diamond');
  await expect(other.locator('#result-streak svg > use')).toHaveAttribute('href', '#flame-4');
  await expect(other.locator('.result-heading strong')).toHaveText(['Monster', 'Gebiete', 'NPCs', 'Skill']);
  await expect(other.locator('.result-score')).toHaveText([
    'Gelöst in 1 Versuch.', 'Nicht gelöst nach 6 Versuchen.', '1 Schritt Abstand', 'Gelöst in 1 Versuch.',
  ]);
  await expect(other.locator('details[open]')).toHaveCount(0);
  const summaries = other.locator('summary');
  await summaries.first().focus();
  await other.keyboard.press('Enter');
  await expect(other.locator('.result-table tbody th .shared-guess')).toHaveText([answer]);
  await summaries.nth(1).click();
  await summaries.nth(2).click();
  await summaries.last().click();
  await expect(other.locator('details[open]')).toHaveCount(4);
  await expect(other.locator('.result-distances strong')).toHaveText(['0 Schritte', '1 Schritt', '0 Schritte']);
  await expect(other.getByText(/sobald du/)).toHaveCount(2);
  await expect(other.getByText('Zielart')).toBeVisible();
  await summaries.first().press('Space');
  await expect(other.locator('details[open]')).toHaveCount(3);
  await expect(other.locator('.result-table tbody th .shared-guess')).toBeHidden();
  await other.setViewportSize({ width: 320, height: 800 });
  await summaries.first().click();
  const row = other.locator('.named-guesses tbody tr').first();
  await expect(row.getByRole('rowheader')).toHaveText(answer);
  await expect(row.getByRole('cell')).toHaveCount(4);
  await expect(other.locator('.result-table[data-category=gebiete] tbody th')).toHaveText(['1', '2', '3', '4', '5', '6']);
  expect(await other.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await other.route('**/data/monster.csv', route => route.fulfill({ status: 503 }));
  await other.reload();
  await summaries.first().click();
  await expect(other.getByText(/Tipps konnten nicht geladen/)).toBeVisible();
  await expect(other.locator('.result-table[data-category=monster] tbody th')).toHaveText(['1']);
  await expect(other.getByRole('link', { name: 'Selbst spielen' })).toHaveJSProperty('href', page.url());
});
