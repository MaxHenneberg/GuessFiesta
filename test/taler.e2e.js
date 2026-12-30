import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { taler, talerPuzzle } from '../src/taler.js';

const url = './?kategorie=taler';
const data = JSON.parse(await readFile(new URL('../data/taler.json', import.meta.url), 'utf8'));
const date = '2026-12-29';
const { answer } = talerPuzzle(data, date);

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(date + 'T12:00Z'));
  // Exercise the standalone Pages fallback. discord.e2e.js covers the configured endpoint.
  await page.route('**/src/result-config.js', route =>
    route.fulfill({ contentType: 'text/javascript', body: 'export const shareEndpoint = "";' }));
  await page.route('https://assets.frontend.gamigo.com/**', route =>
    route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="70" height="70"/>' }));
});

for (const stage of [1, 2, 3]) {
  test('Taler All-In after clue ' + stage + ' reveals everything and locks on reload', async ({ page }) => {
    const images = [];
    page.on('request', request => { if (request.url() === answer.image) images.push(request.url()); });
    await page.goto(url);
    const input = page.getByLabel('Dein Tipp in Talern');
    const cards = page.locator('#taler-cards');
    const next = page.locator('#taler-next');
    const allIn = page.getByRole('button', { name: 'All-In' });
    await expect(cards).toContainText(answer.category.replace(/^Permanente Reittier$/, 'Permanente Reittiere'));
    await expect(cards.locator('img')).toHaveCount(0);
    expect(images).toHaveLength(0);
    await expect(page.locator('#taler-name')).toBeEmpty();
    await expect(page.locator('#win')).toBeHidden();
    await input.fill('1,5');
    await allIn.click();
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#taler-error')).toBeVisible();
    await expect(page.locator('#taler-stage')).toHaveText('Runde 1 von 3 · Kategorie');
    if (stage >= 2) {
      await input.fill('1.234');
      await input.press('Enter');
      await expect(cards.locator('img')).toHaveAttribute('src', answer.image);
      await expect(cards.locator('img')).toHaveAttribute('alt', 'Shopartikel');
      await expect(page.locator('#taler-name')).toBeEmpty();
      await page.reload();
      await expect(input).toHaveValue('1234');
      await expect(cards.locator('img')).toBeVisible();
      await expect(page.locator('#streak-count')).toHaveText('0');
    }
    if (stage === 3) {
      await input.fill('999999');
      await next.click();
      await expect(page.locator('#taler-name')).toHaveText(answer.name);
      await expect(next).toBeHidden();
      await expect(input).toHaveValue('999999');
    }
    await expect(page.locator('#win-summary')).toBeEmpty();
    await input.fill(String(answer.price + stage - 2));
    await allIn.press('Enter');
    await expect(page.locator('#win-summary')).toContainText(['1 Taler zu niedrig', 'Volltreffer!', '1 Taler zu hoch'][stage - 1]);
    await expect(page.locator('#win-summary')).toContainText(taler(answer.price));
    await expect(cards.locator('img')).toBeVisible();
    await expect(page.locator('#taler-name')).toHaveText(answer.name);
    await expect(cards.locator('small:not(:empty)')).toHaveCount(stage);
    await expect(input).toBeHidden();
    await page.reload();
    await expect(page.locator('#taler-stage')).toHaveText('All-In in Runde ' + stage + ' von 3');
    await expect(allIn).toBeHidden();
    await expect(page.locator('#streak-count')).toHaveText('1');
    await expect(page.locator('#share-preview')).toHaveAttribute('href', new RegExp('taler=' + stage + '[.]' + Math.abs(stage - 2)));
    await page.goto(await page.locator('#share-preview').getAttribute('href'));
    await page.locator('summary').click();
    await expect(page.locator('.result-detail')).toContainText('All-In in Runde ' + stage);
    await expect(page.locator('body')).not.toContainText(answer.name);
  });
}

test('All-In from another tab wins over a stale guess', async ({ page }) => {
  await page.goto(url);
  const other = await page.context().newPage();
  await other.clock.setFixedTime(new Date(date + 'T12:00Z'));
  await other.addInitScript(() => window.addEventListener('storage', event => event.stopImmediatePropagation(), true));
  await other.route('https://**', route => route.abort());
  await other.goto(url);
  await other.locator('#taler-input').fill('2400');
  await page.locator('#taler-input').fill('5600');
  await page.locator('#taler-all-in').click();
  await expect(page.locator('#win')).toBeVisible();
  await other.locator('#taler-all-in').click();
  await expect(other.locator('#win-summary')).toContainText('Dein Tipp · 5.600 Taler');
  await expect(other.locator('#taler-name')).toHaveText(answer.name);
  await expect(other.locator('#taler-cards .covered')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#win-summary')).toContainText('Dein Tipp · 5.600 Taler');
});

test('a missing shop image does not prevent All-In', async ({ page }) => {
  await page.route('https://assets.frontend.gamigo.com/**', route => route.abort());
  await page.goto(url);
  await page.locator('#taler-input').fill('2400');
  await page.locator('#taler-next').click();
  await expect(page.locator('#taler-picture')).toHaveText('Bild nicht verfügbar');
  await page.locator('#taler-all-in').click();
  await expect(page.locator('#win-summary')).toContainText('Dein Tipp · 2.400 Taler');
});

test('long clues fit on mobile and fast edits after revealing a clue are not overwritten', async ({ page }) => {
  const item = { ...answer, category: 'Zeitlich begrenzte Reittiere', name: 'Aura des Fluchs des Dunklen Zauberers (5% Geschwindigkeit)(5% Schaden)(5% Kritisch)(30 Tage)' };
  await page.route('**/data/taler.json', route => route.fulfill({ json: { asOf: date, items: [item] } }));
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto(url);
  const input = page.locator('#taler-input');
  await expect(page.locator('#taler-category')).toHaveText(item.category);
  expect(await page.locator('#taler-category').evaluate(el => el.offsetHeight)).toBeLessThan(30);
  await input.fill('4356');
  await page.locator('#taler-next').click();
  await input.fill('1456');
  await page.locator('#taler-next').click();
  await input.fill('999999');
  await page.locator('#taler-all-in').click();
  await expect(page.locator('#win-summary')).toContainText('Dein Tipp · 999.999 Taler');
  await expect(page.locator('#taler-name')).toHaveText(item.name);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('missing price list leaves other games playable', async ({ page }) => {
  await page.route('**/data/taler.json', route => route.fulfill({ status: 503 }));
  await page.goto(url);
  await expect(page.locator('#taler-stage')).toContainText('Shopdaten konnten nicht geladen werden');
  await expect(page.locator('#taler-form')).toBeHidden();
  await page.locator('#monster').click();
  await expect(page.locator('#monster-search')).toBeEnabled();
});
