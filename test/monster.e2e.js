import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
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

test('real CSV guesses include both inclusive level boundaries, arrows and win persistence', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await expect(page.getByText('Dein erster Tipp erscheint hier mit seinen Vergleichshinweisen.')).toBeVisible();
  const examples = [
    ['Magmaton', '↑Leicht höher'],
    ['Malephar', '↓Leicht niedriger'],
    ['Flammenmaulwurf', '↑Höher'],
    ['Dunkler Affe', '↓Niedriger'],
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
  await expect(page.getByText('5 Versuche', { exact: true })).toBeVisible();
  await exactGuess(page, 'Schnecke');
  await expect(page.getByRole('heading', { name: 'Richtig geraten!' })).toBeVisible();
  await expect(page.getByRole('combobox')).toBeHidden();
  await page.reload();
  await expect(page.getByText('Gelöst in 6 Versuchen.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('name-only suggestions lead to a separate keyboard-accessible variant choice', async ({ page }) => {
  const input = page.getByRole('combobox', { name: 'Dein Tipp' });
  const options = page.getByRole('listbox', { name: 'Passende Monster' });
  await input.focus();
  await input.fill('Skelettbogenschuetze');
  await expect(options.getByRole('option', { name: 'Skelettbogenschütze', exact: true })).toHaveCount(1);
  await expect(options).not.toContainText(/Level|Goldene Hügel/);
  await expect(page.getByRole('combobox', { name: 'Variante' })).toBeHidden();
  await input.press('Escape');
  await expect(options).toBeHidden();
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(options).toBeHidden();
  await expect(input).toHaveValue('Skelettbogenschütze');
  const variant = page.getByRole('combobox', { name: 'Variante' });
  await expect(variant).toBeFocused();
  await expect(variant.locator('option')).toHaveCount(5);
  await selectVariant(page, /Level 30.*Goldene Hügel/);
  await page.getByRole('button', { name: 'Raten' }).click();
  await expect(rowWith(page, 'Skelettbogenschütze').getByRole('cell').nth(2)).toContainText('30');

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
  const variant = page.getByRole('combobox', { name: 'Variante' });
  await expect(variant.locator('option')).toHaveCount(3);
  await expect(variant.locator('option').filter({ hasText: /Level 80.*Gordon/ })).toHaveCount(1);
  await selectVariant(page, /Level 69.*Kristallschloss/);
  await page.getByRole('button', { name: 'Raten' }).click();
  await expect(page.getByRole('heading', { name: 'Richtig geraten!' })).toBeVisible();
  await expect(page.getByText('Gelöst in 1 Versuch.')).toBeVisible();
});

test('a saved result can be copied and opened in a clean browser with only its URL', async ({ page, browser }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await exactGuess(page, 'Magmaton');
  await exactGuess(page, 'Schnecke');
  await page.reload();
  await page.getByRole('button', { name: 'Ergebnislink kopieren' }).click();
  await expect(page.getByText('Ergebnislink kopiert.')).toBeVisible();
  const copied = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  expect(copied.searchParams.get('r')).toBe('v1.2026-04-06.8f');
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
      await result.route('https://maxhenneberg.github.io/**/styles.css', async route => {
        await route.fulfill({ contentType: 'text/css', body: await readFile(new URL('../dist/styles.css', import.meta.url)) });
      });
      await result.route('https://maxhenneberg.github.io/**/favicon.png', route => route.abort());
    }

    await result.goto(copied.href);
    await expect(result.getByRole('heading', { name: 'Geteiltes Ergebnis' })).toBeVisible();
    await expect(result.getByText('Gelöst in 2 Versuchen.')).toBeVisible();
    await expect(result.getByText('6. April 2026')).toBeVisible();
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
  await page.getByRole('button', { name: 'Ergebnislink kopieren' }).click();
  const fallback = page.getByRole('textbox', { name: 'Ergebnislink' });
  await expect(fallback).toBeFocused();
  await expect(fallback).toHaveValue(/\?[^#]*r=v1\.2026-04-06\.f/);
  expect(await fallback.evaluate(node => [node.selectionStart, node.selectionEnd])).toEqual([0, (await fallback.inputValue()).length]);

  await page.getByRole('button', { name: 'Für Discord kopieren' }).click();
  const discord = page.getByRole('textbox', { name: 'Discord-Nachricht' });
  await expect(discord).toBeFocused();
  await expect(discord).toHaveValue(/Gelöst in 1 Versuch\.\n\n🟩🟩🟩🟩\n\nhttps?:\/\//);
  expect(await discord.evaluate(node => [node.selectionStart, node.selectionEnd])).toEqual([0, (await discord.inputValue()).length]);
});

test('Discord copies a ready message and Twitter opens the same result in its composer', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async value => { window.copiedShare = value; } },
  }));
  await page.reload();
  await exactGuess(page, 'Magmaton');
  await exactGuess(page, 'Schnecke');
  await page.reload();

  const share = page.getByRole('group', { name: 'Ergebnis teilen' });
  await share.getByRole('button', { name: 'Für Discord kopieren' }).click();
  await expect(page.getByText('Discord-Nachricht kopiert. Füge sie in Discord ein.')).toBeVisible();
  const discord = await page.evaluate(() => window.copiedShare);
  const link = discord.split('\n').at(-1);
  expect(discord).toContain('GuessFiesta · Monster · 06.04.2026\nGelöst in 2 Versuchen.\n\n🟩🟥🟥🟥\n🟩🟩🟩🟩');
  expect(discord).not.toMatch(/Schnecke|Magmaton/);
  expect(new URL(link).searchParams.get('r')).toBe('v1.2026-04-06.8f');

  await page.context().route(/^https:\/\/x\.com\/intent\/tweet\?/, route =>
    route.fulfill({ contentType: 'text/html', body: '<title>Twitter/X test composer</title>' }));
  const [composer] = await Promise.all([
    page.waitForEvent('popup'),
    share.getByRole('link', { name: 'Auf Twitter/X teilen' }).click(),
  ]);
  await composer.waitForURL('https://x.com/intent/tweet?**');
  const intent = new URL(composer.url());
  expect(intent.searchParams.get('url')).toBe(link);
  expect(intent.searchParams.get('text')).toBe(discord.split('\n\n').slice(0, -1).join('\n\n'));
  await composer.close();

  await share.getByRole('button', { name: 'Ergebnislink kopieren' }).click();
  expect(await page.evaluate(() => window.copiedShare)).toBe(link);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
