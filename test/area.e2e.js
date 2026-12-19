import { expect, test } from '@playwright/test';
import worker from '../worker/index.js';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-08T12:00:00Z'));
  // CI must be independent of the external CDN. Match only loading screens.
  await page.route(/https:\/\/static\.wikia\.nocookie\.net\/.*_Load\.png\//, route =>
    route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"/>' }));
  await page.goto('./');
  await page.getByRole('link', { name: 'Gebiete' }).click();
  await expect(page.getByPlaceholder('Gebietsname')).toBeEnabled();
});

test('areas support keyboard guesses, corrections, overlap details and separate saved games', async ({ page }) => {
  const input = page.getByRole('combobox', { name: 'Dein Tipp' });
  await expect(page.getByRole('heading', { name: 'Das Gebiet des Tages' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Gebiete' })).toHaveAttribute('aria-current', 'page');
  await input.fill('xyz');
  await input.press('Enter');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#search-message')).toHaveText('Kein passendes Gebiet gefunden.');
  await input.fill('sandb');
  await expect(page.getByRole('listbox', { name: 'Passende Gebiete' })).toBeVisible();
  await input.press('Escape');
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(input).toHaveValue('Sandbucht');
  await input.press('Enter');
  const row = page.getByRole('row').filter({ hasText: 'Sandbucht' });
  await expect(row.getByRole('cell')).toHaveCount(4);
  await expect(row.getByRole('cell').nth(1)).toContainText('9↑Höher');
  await expect(row.locator('summary')).toHaveText('3 von 17');
  await row.locator('summary').click();
  await expect(row.getByText('Hungriger Wolf · Kleiner Grünling · Schnelle Schildie')).toBeVisible();
  await input.fill('Sandbucht');
  await input.press('Enter');
  await expect(page.locator('#search-message')).toHaveText('Dieses Gebiet hast du bereits geraten.');
  await input.fill('Verborgenes Gefaengnis 1. Etage');
  await input.press('Enter');
  await expect(page.getByRole('rowheader', { name: 'Verborgenes Gefängnis 1. Etage' })).toBeVisible();
  await page.getByText('Wie lese ich die Hinweise?').click();
  await expect(page.getByText(/gerundeten Median/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole('link', { name: 'Monster', exact: true }).click();
  await expect(page.getByPlaceholder('Monstername')).toBeEnabled();
  await expect(page.locator('#attempt-count')).toHaveText('0 / 6');
  await page.getByRole('link', { name: 'Gebiete' }).click();
  await expect(page.locator('#attempt-count')).toHaveText('2 / 6');
  await page.clock.setFixedTime(new Date('2026-12-08T23:00:00Z'));
  await page.reload();
  await expect(input).toBeEnabled();
  await expect(page.locator('#attempt-count')).toHaveText('0 / 6');
});

test('winning, restoring and sharing an area round keeps category and shows the completed player the actual guesses', async ({ page }) => {
  // Keep the static fallback covered even when CI builds with RESULT_SHARE_ENDPOINT.
  await page.route('**/src/result-config.js', route =>
    route.fulfill({ contentType: 'text/javascript', body: 'export const shareEndpoint = "";' }));
  await page.reload();
  const input = page.getByPlaceholder('Gebietsname');
  for (const name of ['Sandbucht', 'Nebelwald']) {
    await input.fill(name);
    await page.getByRole('button', { name: 'Raten' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Richtig geraten!' })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Gelöst in 2 Versuchen.')).toBeVisible();
  const intent = new URL(await page.getByRole('link', { name: 'Auf Twitter/X teilen' }).getAttribute('href'));
  expect(intent.searchParams.get('text')).toContain('GuessFiesta · Gebiete');
  const link = intent.searchParams.get('url');
  expect(link).toBe(new URL('ergebnis/gebiete-w2.html?r=v2.2026-12-08.waf.1lab2an.2k5fcv&streak=1&tier=1', page.url()).href);
  await page.goto(link);
  await page.locator('.result-heading').filter({ hasText: 'Details' }).click();
  await expect(page.getByRole('columnheader')).toHaveText(['Tipp', 'Typ', 'Level', 'Arten', 'Monster']);
  await expect(page.locator('.result-table tbody th .shared-guess')).toHaveText(['Sandbucht', 'Nebelwald']);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', 'GuessFiesta · Gebiete · 2/6');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('link', { name: 'Selbst spielen' }).click();
  await expect(page.getByText('Gelöst in 2 Versuchen.')).toBeVisible();
});

test('Discord and X share the same area card and link back to the area puzzle', async ({ page }) => {
  await page.route('**/src/result-config.js', route =>
    route.fulfill({ contentType: 'text/javascript', body: 'export const shareEndpoint = "https://result.example.test/";' }));
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async value => { window.copiedShare = value; } },
  }));
  await page.reload();
  const input = page.getByPlaceholder('Gebietsname');
  for (const name of ['Sandbucht', 'Nebelwald']) {
    await input.fill(name);
    await input.press('Enter');
  }
  await page.reload();
  await page.getByRole('button', { name: 'Discord-Link kopieren' }).click();
  const link = await page.evaluate(() => window.copiedShare);
  const token = 'v2.2026-12-08.waf.1lab2an.2k5fcv';
  expect(link).toBe('https://result.example.test/?p=1&kategorie=gebiete&r=' + token + '&card=6&streak=1&tier=1');
  const intent = new URL(await page.getByRole('link', { name: 'Auf Twitter/X teilen' }).getAttribute('href'));
  expect(intent.searchParams.get('url')).toBe(link);
  expect(intent.searchParams.get('text')).toContain('GuessFiesta · Gebiete');

  const response = worker.fetch(new Request(link));
  const html = await response.text();
  expect(html).toContain('property="og:title" content="GuessFiesta · 1 Tag in Serie · Feuer"');
  expect(html).toContain('Gebiete 2/6');
  expect(html).toContain('https://result.example.test/preview.png?r=' + token + '&amp;streak=1&amp;tier=1&amp;kategorie=gebiete&amp;card=6');
  expect(html).not.toMatch(/Sandbucht|Nebelwald/);
  await page.route(link, route => route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: html }));
  const base = 'https://maxhenneberg.github.io/GuessFiesta/previews/pr-1/';
  const local = new URL('./', page.url()).href;
  await page.route(base + '**', async route => {
    const response = await page.request.get(route.request().url().replace(base, local));
    await route.fulfill({ response });
  });
  await page.goto(link);
  await expect(page).toHaveURL(base + 'ergebnis/gebiete.html?r=' + token + '&streak=1&tier=1');
  await expect(page.locator('#result-streak strong')).toHaveText('1 Tag in Serie');
  await page.locator('.result-heading').filter({ hasText: 'Details' }).click();
  await expect(page.getByRole('columnheader')).toHaveText(['Tipp', 'Typ', 'Level', 'Arten', 'Monster']);
  await expect(page.getByText('Gelöst in 2 Versuchen.')).toBeVisible();
  await expect(page.getByText(/Sandbucht|Nebelwald/)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Selbst spielen' })).toHaveJSProperty('href', base + '?kategorie=gebiete');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('missing area data produces an actionable error', async ({ page }) => {
  await page.route('**/data/monster.csv', route => route.fulfill({ status: 503 }));
  await page.reload();
  await expect(page.locator('#search-message')).toBeVisible();
  await expect(page.locator('#search-message')).toHaveText('Gebietsdaten konnten nicht geladen werden. Lade die Seite erneut.');
  await expect(page.getByPlaceholder('Gebietsname')).toBeDisabled();
});

test('guesses show their own 4:3 loading screens before and after restoring a solved round', async ({ page }) => {
  const input = page.getByPlaceholder('Gebietsname');
  const guesses = ['Helgas Grab (Hölle)', 'Nebelwald'];
  for (const name of guesses) {
    await input.fill(name);
    await input.press('Enter');
    const row = page.getByRole('rowheader').filter({ hasText: name });
    const screen = row.getByRole('img', { name: 'Ladebildschirm von ' + name });
    await expect(screen).toBeVisible();
    await expect(screen).toHaveAttribute('referrerpolicy', 'origin');
    expect(decodeURIComponent(await screen.getAttribute('src')).replaceAll('_', ' ')).toContain('/' + name + ' Load.png/');
    const box = await screen.boundingBox();
    expect(box.width / box.height).toBeCloseTo(4 / 3, 1);
    expect(box.width).toBeGreaterThanOrEqual(80);
  }
  await expect(page.getByRole('heading', { name: 'Richtig geraten!' })).toBeVisible();
  await page.reload();
  for (const name of guesses) {
    await expect(page.getByRole('rowheader').getByRole('img', { name: 'Ladebildschirm von ' + name })).toBeVisible();
  }
  await expect(page.locator('.area-mark')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a failed image retains its frame, name and playable hints', async ({ page }) => {
  await page.route('**/Sandbucht_Load.png/**', route => route.fulfill({ status: 404 }));
  const input = page.getByPlaceholder('Gebietsname');
  await input.fill('Sandbucht');
  await input.press('Enter');
  const row = page.getByRole('row').filter({ hasText: 'Sandbucht' });
  await expect(row.locator('img')).toHaveCount(0);
  await expect(row.getByRole('img', { name: 'Kein Bild verfügbar' })).toBeVisible();
  await expect(row.getByRole('cell')).toHaveCount(4);
  const frame = await row.locator('.load-screen').boundingBox();
  await input.fill('Nebelwald');
  await input.press('Enter');
  await expect(page.getByText('Gelöst in 2 Versuchen.')).toBeVisible();
  const loaded = await page.getByRole('rowheader').filter({ hasText: 'Nebelwald' }).locator('.load-screen').boundingBox();
  expect(frame.width).toBe(loaded.width);
  expect(frame.height).toBe(loaded.height);
});
