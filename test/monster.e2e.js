import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseMonsters } from '../src/monster.js';
import worker from '../worker/index.js';

const portrait = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0uUAAAAASUVORK5CYII=', 'base64');

async function exactGuess(page, name) {
  await page.getByRole('combobox', { name: 'Dein Tipp' }).fill(name);
  await page.getByRole('button', { name: 'Raten' }).click();
}

async function selectVariant(page, description) {
  const variant = page.getByRole('combobox', { name: 'Variante' });
  const option = variant.locator('option').filter({ hasText: description });
  await expect(option).toHaveCount(1);
  await variant.selectOption(await option.getAttribute('value'));
}

function rowWith(page, name) {
  return page.getByRole('row').filter({ has: page.getByRole('rowheader', { name }) });
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-04-06T12:00:00Z'));
  await page.route('https://static.wikia.nocookie.net/**', route =>
    route.fulfill({ contentType: 'image/png', body: portrait }));
  await page.goto('./');
  await expect(page.getByRole('combobox')).toBeEnabled();
});

test('different grid references on the same map show a matching Fundort after reload', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-17T12:00:00Z'));
  await page.reload();
  for (const name of ['Lavavivi', 'Verfluchter Ritterfürst', 'Verfluchter Ritter']) {
    await exactGuess(page, name);
  }
  await expect(page.locator('#win-summary')).toContainText('Verfluchter Ritter');
  await page.reload();
  const locations = page.locator('#guess-rows td:last-child');
  await expect(locations.locator('.cell-value')).toHaveText(Array(3).fill('Lodernde Mine'));
  await expect(locations.locator('.cell-hint')).toHaveText(Array(3).fill('✓Stimmt'));
});

test('variant labels show only the map and retain the selected floor', async ({ page }) => {
  await page.route('**/data/monster.csv', route => route.fulfill({
    contentType: 'text/csv; charset=utf-8',
    body: [
      'Name,Klasse,Typ,Level,Fundort,Bildlink',
      'Ritter,,,10,Lodernde Mine F6/7,',
      'Ritter,,,20,Verborgenes Gefängnis 1. Etage I7,',
    ].join('\n'),
  }));
  await page.reload();
  await exactGuess(page, 'Ritter');
  await expect(page.locator('#monster-variant option:not(:disabled)')).toHaveText([
    'Level 10 · Lodernde Mine', 'Level 20 · Verborgenes Gefängnis 1. Etage',
  ]);
  await selectVariant(page, /Level 20/);
  await expect(page.locator('#selected-variant')).toHaveText('Level 20 · Verborgenes Gefängnis 1. Etage');
});

test('real CSV guesses include both inclusive level boundaries, arrows and win persistence', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await expect(page.getByText('Dein erster Tipp erscheint hier mit seinen Vergleichshinweisen.')).toBeVisible();
  const examples = [
    ['Magmaton', '↑Leicht höher'],
    ['Rhinofürst', '✓Stimmt'],
    ['Flammenmaulwurf', '↑Höher'],
    ['Riesiger Kaiman', '✓Stimmt'],
    ['Schatten', '✓Stimmt'],
  ];

  for (const [name, hint] of examples) {
    await exactGuess(page, name);
    await expect(rowWith(page, name).getByRole('cell').nth(2)).toContainText(hint);
  }

  await expect(page.getByRole('columnheader', { name: 'Level' })).toHaveCount(1);
  const image = rowWith(page, 'Magmaton').getByRole('img', { name: 'Porträt von Magmaton' });
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute('referrerpolicy', 'origin');
  await expect(image).toHaveAttribute('src', /https:\/\/static\.wikia\.nocookie\.net\//);
  expect(await image.evaluate(node => node.naturalWidth)).toBeGreaterThan(0);

  await page.reload();
  await expect(page.locator('#attempt-count')).toHaveText('5 / 6');
  await exactGuess(page, 'Schnecke');
  await expect(page.getByRole('heading', { name: 'Richtig geraten!' })).toBeVisible();
  await expect(page.getByRole('combobox')).toBeHidden();
  await page.reload();
  await expect(page.getByText('Gelöst in 6 Versuchen.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('six misses lock the round and unlock the other player’s guesses across tabs', async ({ page }) => {
  await page.route('**/src/result-config.js', route =>
    route.fulfill({ contentType: 'text/javascript', body: 'export const shareEndpoint = "";' }));
  await page.reload();
  await exactGuess(page, 'Orkjäger');
  await selectVariant(page, /Level 69.*Kristallschloss/);
  await page.getByRole('button', { name: 'Raten' }).click();
  for (const name of ['Magmaton', 'Rhinofürst', 'Flammenmaulwurf', 'Riesiger Kaiman']) {
    await exactGuess(page, name);
  }
  for (const name of ['Magmaton', 'unbekannt']) {
    await exactGuess(page, name);
    await expect(page.locator('#attempt-count')).toHaveText('5 / 6');
    await expect(page.locator('#win')).toBeHidden();
  }
  await exactGuess(page, 'Schatten');
  await expect(page.locator('#win')).toBeFocused();
  await expect(page.locator('#win-summary')).toContainText('Nicht gelöst');
  await expect(page.locator('#win-summary .answer')).toHaveText('Schnecke');
  await expect(page.locator('#guess-form')).toBeHidden();
  await expect(page.locator('#attempt-count')).toHaveText('6 / 6');
  const tweet = new URL(await page.locator('#share-twitter').getAttribute('href'));
  expect(tweet.searchParams.get('text')).toContain('Nicht gelöst nach 6 Versuchen.');
  const link = tweet.searchParams.get('url');
  expect(link).toContain('ergebnis/monster-l.html?r=v2.2026-04-06.l');
  await page.reload();
  await expect(page.locator('#win-summary')).toContainText('Schnecke');
  await page.locator('#gebiete').click();
  await expect(page.locator('#monster')).toHaveAccessibleName('Monster Gescheitert');
  await expect(page.locator('#attempt-count')).toHaveText('0 / 6');

  const result = await page.context().newPage();
  await result.goto(link);
  await result.locator('summary').click();
  const list = result.locator('.result-table tbody th .shared-guess');
  await expect(result.locator('.result-detail ol, .result-detail h2')).toHaveCount(0);
  await expect(result.getByRole('rowheader')).toHaveCount(6);
  await expect(list).toHaveCount(6);
  await expect(list.first()).toContainText(/Orkjäger.*Level 69.*Kristallschloss/);
  await expect(list.last()).toHaveText('Schatten');
  await expect(result.locator('.result-score')).toHaveText('Nicht gelöst nach 6 Versuchen.');
  await expect(result.locator('#result-streak strong')).toHaveText('1 Tag in Serie');
  expect(await result.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // Simulate a different viewer playing in the same browser, leaving the link open.
  await page.evaluate(() => localStorage.removeItem('guessfiesta:v1/previews/pr-1:monster:2026-04-06'));
  await expect(list).toHaveCount(0);
  await expect(result.getByRole('rowheader')).toHaveText(['1', '2', '3', '4', '5', '6']);
  await page.locator('#monster').click();
  await exactGuess(page, 'Magmaton');
  await expect(result.locator('.guess-status')).toContainText('sobald du');
  await exactGuess(page, 'Schnecke');
  await expect(page.locator('#monster')).toHaveAccessibleName('Monster Gelöst');
  await expect(list).toHaveCount(6);
  await expect(list.last()).toHaveText('Schatten');
  await result.goto(link.replace('2026-04-06', '2026-04-05'));
  await expect(list).toHaveCount(0);
  await result.goto(new URL('ergebnis/monster.html?r=v1.2026-04-06.8f', page.url()).href);
  await expect(result.locator('#result-streak')).toBeHidden();
  await result.locator('summary').click();
  await expect(result.getByRole('rowheader')).toHaveText(['1', '2']);
  await expect(result.locator('.result-score')).toHaveText('Gelöst in 2 Versuchen.');
  await expect(list).toHaveCount(0);
  await result.close();
});

test('name-only suggestions lead to a separate keyboard-accessible variant choice', async ({ page }) => {
  const input = page.getByRole('combobox', { name: 'Dein Tipp' });
  const options = page.getByRole('listbox', { name: 'Passende Monster' });
  await input.focus();
  await input.fill('Orkjaeger');
  await expect(options.getByRole('option', { name: 'Orkjäger', exact: true })).toHaveCount(1);
  await expect(options).not.toContainText(/Level|Kristallschloss/);
  await expect(page.getByRole('combobox', { name: 'Variante' })).toBeHidden();
  await input.press('Escape');
  await expect(options).toBeHidden();
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(options).toBeHidden();
  await expect(input).toHaveValue('Orkjäger');
  const variant = page.getByRole('combobox', { name: 'Variante' });
  await expect(variant).toBeFocused();
  await expect(variant.locator('option')).toHaveCount(3);
  await selectVariant(page, /Level 69.*Kristallschloss/);
  await page.getByRole('button', { name: 'Raten' }).click();
  await expect(rowWith(page, 'Orkjäger').getByRole('cell').nth(2)).toContainText('69');

  await exactGuess(page, 'not-a-monster');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#search-message')).toHaveText('Kein passendes Monster gefunden.');

  await input.fill('Königskrabbe');
  await options.getByRole('option', { name: 'Königskrabbe', exact: true }).click();
  await selectVariant(page, /Level 8 ·/);
  await page.getByRole('button', { name: 'Raten' }).click();
  await expect(rowWith(page, 'Königskrabbe').getByRole('img', { name: 'Kein Bild verfügbar' })).toBeVisible();
  await expect(input).not.toHaveAttribute('aria-invalid');

  await page.getByText('Wie lese ich die Hinweise?').click();
  await expect(page.getByText(/höchstens 10/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('a failed data request gives a visible error and disables guessing', async ({ page }) => {
  await page.route('**/data/monster.csv', route => route.fulfill({ status: 503 }));
  await page.reload();
  await expect(page.getByText('Das Tagesrätsel ist gerade nicht verfügbar.')).toBeVisible();
  await expect(page.getByRole('combobox')).toBeDisabled();
});

test('equivalent level 69 source records share one winning choice', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-01-14T12:00:00Z'));
  await page.reload();
  const input = page.getByRole('combobox', { name: 'Dein Tipp' });
  await input.fill('Dunkler Findling');
  const options = page.getByRole('listbox', { name: 'Passende Monster' });
  await expect(options.getByRole('option')).toHaveText('Dunkler Findling');
  await options.getByRole('option').click();
  await expect(page.getByRole('combobox', { name: 'Variante' })).toBeHidden();
  await page.getByRole('button', { name: 'Raten' }).click();
  await expect(rowWith(page, 'Dunkler Findling').getByRole('cell').nth(2)).toContainText('69');
  await expect(rowWith(page, 'Dunkler Findling').getByRole('cell').nth(3)).toContainText('Kristallschloss');
  await expect(page.getByRole('heading', { name: 'Richtig geraten!' })).toBeVisible();
  await expect(page.getByText('Gelöst in 1 Versuch.')).toBeVisible();
});

test('a saved Kingdom Quest win no longer blocks the regular puzzle or its remaining variants', async ({ page }) => {
  const records = parseMonsters(await readFile(new URL('../data/monster.csv', import.meta.url), 'utf8'));
  const ids = ['Magmaton', 'Powerschleim', 'Wilder Imp'].map(name =>
    records.find(entry => entry.name === name && (name !== 'Wilder Imp' || entry.levels[0] === 8)).id);
  await page.clock.setFixedTime(new Date('2026-12-15T12:00:00Z'));
  await page.evaluate(ids => localStorage.setItem('guessfiesta:v1/previews/pr-1:monster:2026-12-15', JSON.stringify(ids)), ids);
  await page.reload();
  await expect(page.locator('#guess-rows tr')).toHaveCount(1);
  await expect(rowWith(page, 'Magmaton')).toBeVisible();
  await expect(page.locator('#win')).toBeHidden();
  for (const name of ['Powerschleim', 'Supervisor-Feuergolem', 'Malephar', 'Dunkler Affe']) {
    await page.locator('#monster-search').fill(name);
    await expect(page.locator('#monster-options')).toBeHidden();
    await page.locator('#monster-search').press('Enter');
    await expect(page.locator('#search-message')).toHaveText('Kein passendes Monster gefunden.');
  }
  await exactGuess(page, 'Wilder Imp');
  await expect(rowWith(page, 'Wilder Imp').getByRole('cell').nth(2)).toContainText('32');
  await expect(rowWith(page, 'Wilder Imp').getByRole('cell').nth(3)).toContainText('Mondscheingrab');
  await exactGuess(page, 'Lavavivi');
  await page.reload();
  await expect(page.getByText('Gelöst in 3 Versuchen.')).toBeVisible();
});

test('a saved result can be copied and opened in a clean browser with only its URL', async ({ page, browser }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await exactGuess(page, 'Magmaton');
  await exactGuess(page, 'Schnecke');
  await page.reload();
  await page.getByRole('button', { name: 'Discord-Link kopieren' }).click();
  await expect(page.getByText('Discord-Link kopiert.')).toBeVisible();
  const copied = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  expect(copied.searchParams.get('r')).toBe('v2.2026-04-06.w8f.1s3i5p9.1aj5378');
  expect(copied.href).not.toMatch(/Magmaton|Schnecke|Level|Brennender/i);

  const guest = await browser.newContext({ viewport: page.viewportSize() });
  try {
    const result = await guest.newPage();
    const requests = [];
    result.on('request', request => requests.push(request.url()));
    if (copied.origin !== new URL(page.url()).origin) {
      await result.route(url => url.origin === copied.origin, async route => {
        const response = worker.fetch(new Request(route.request().url()));
        await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
      });
      const base = 'https://maxhenneberg.github.io/GuessFiesta/previews/pr-1/';
      await result.route(base + '**', async route => {
        const response = await result.request.get(route.request().url().replace(base, page.url()));
        await route.fulfill({ response });
      });
    }

    await result.goto(copied.href);
    await expect(result.getByRole('heading', { name: 'Geteiltes Ergebnis' })).toBeVisible();
    await expect(result.getByText('Gelöst in 2 Versuchen.')).toBeVisible();
    await expect(result.getByText('6. April 2026')).toBeVisible();
    await expect(result.locator('.result-table')).toBeHidden();
    await result.locator('summary').click();
    const pattern = result.getByRole('table', { name: 'Hinweismuster' });
    await expect(pattern.getByRole('row')).toHaveCount(3);
    await expect(pattern.locator('tbody tr').first()).toContainText(/🟩.*🟥.*🟥.*🟥/);
    await expect(pattern.locator('tbody tr').last()).toContainText(/🟩.*🟩.*🟩.*🟩/);
    expect(await result.evaluate(() => localStorage.length)).toBe(0);
    expect(requests.some(url => /monster\.csv|wikia|\/src\/app\.js/.test(url))).toBe(false);
    await expect(result.getByText(/Schnecke|Magmaton|Brennender Fels/)).toHaveCount(0);
    expect(await result.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    copied.searchParams.set('r', 'v3.2026-04-06.8f');
    await result.goto(copied.href);
    await expect(result.getByText('Dieser Ergebnislink ist ungültig oder unvollständig.')).toBeVisible();
    await expect(result.getByRole('link', { name: 'Selbst spielen' })).toBeVisible();
  } finally {
    await guest.close();
  }
});

test('sharing offers a selected manual link when clipboard access fails', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async () => { throw new Error('test denied clipboard'); } },
  }));
  await page.reload();
  await exactGuess(page, 'Schnecke');
  await page.getByRole('button', { name: 'Discord-Link kopieren' }).click();
  const fallback = page.getByRole('textbox', { name: 'Discord-Link' });
  await expect(fallback).toBeFocused();
  await expect(fallback).toHaveValue(/\?[^#]*r=v2\.2026-04-06\.wf\.1aj5378/);
  expect(await fallback.evaluate(node => [node.selectionStart, node.selectionEnd])).toEqual([0, (await fallback.inputValue()).length]);

  expect(await fallback.inputValue()).toBe(new URL(await fallback.inputValue()).href);
});

test('Discord copies only the link and Twitter keeps its prefilled text', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async value => { window.copiedShare = value; } },
  }));
  await page.reload();
  await exactGuess(page, 'Magmaton');
  await exactGuess(page, 'Schnecke');
  await page.reload();

  const share = page.getByRole('group', { name: 'Ergebnis teilen' });
  await expect(share.getByRole('button')).toHaveCount(1);
  await share.getByRole('button', { name: 'Discord-Link kopieren' }).click();
  await expect(page.getByText('Discord-Link kopiert.')).toBeVisible();
  const link = await page.evaluate(() => window.copiedShare);
  const resultUrl = new URL(link);
  expect(link).toBe(resultUrl.href);
  expect(link).not.toMatch(/\s|🟥|🟩|Schnecke|Magmaton/u);
  expect(resultUrl.searchParams.get('r')).toBe('v2.2026-04-06.w8f.1s3i5p9.1aj5378');
  if (resultUrl.origin !== new URL(page.url()).origin) expect(resultUrl.searchParams.get('card')).toBe('5');

  await page.context().route(/^https:\/\/x\.com\/intent\/tweet\?/, route =>
    route.fulfill({ contentType: 'text/html', body: '<title>Twitter/X test composer</title>' }));
  const [composer] = await Promise.all([
    page.waitForEvent('popup'),
    share.getByRole('link', { name: 'Auf Twitter/X teilen' }).click(),
  ]);
  await composer.waitForURL('https://x.com/intent/tweet?**');
  const intent = new URL(composer.url());
  expect(intent.searchParams.get('url')).toBe(link);
  expect(intent.searchParams.get('text')).toBe('GuessFiesta · Monster · 06.04.2026\nGelöst in 2 Versuchen.\n\n🟩🟥🟥🟥\n🟩🟩🟩🟩');
  await composer.close();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
