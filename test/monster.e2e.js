import { expect, test } from '@playwright/test';

const portrait = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0uUAAAAASUVORK5CYII=', 'base64');

async function exactGuess(page, name) {
  await page.getByRole('combobox').fill(name);
  await page.getByRole('button', { name: 'Raten' }).click();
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

test('keyboard selection distinguishes duplicates and empty, missing and invalid states recover', async ({ page }) => {
  const input = page.getByRole('combobox');
  await input.focus();
  await input.fill('Skelettbogenschuetze');
  await expect(page.getByRole('option', { name: /^Skelettbogenschütze Level / })).toHaveCount(4);
  await expect(page.getByRole('option', { name: /Level 30.*Goldene Hügel/ })).toBeVisible();
  await input.press('Escape');
  await expect(page.getByRole('option')).toHaveCount(0);
  await input.press('ArrowDown');
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(page.getByRole('option')).toHaveCount(0);
  await expect(input).toHaveValue('Skelettbogenschütze');
  await input.press('Enter');
  await expect(rowWith(page, 'Skelettbogenschütze').getByRole('cell').nth(2)).toContainText('30');

  await exactGuess(page, 'not-a-monster');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#search-message')).toHaveText('Kein passendes Monster gefunden.');

  await input.fill('Königskrabbe');
  await page.getByRole('option', { name: /Level 8/ }).click();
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
  const input = page.getByRole('combobox');
  await input.fill('Dunkler Findling');
  await expect(page.getByRole('option')).toHaveCount(2);
  await expect(page.getByRole('option', { name: /Level 80.*Gordon/ })).toBeVisible();
  await page.getByRole('option', { name: /Level 69.*Kristallschloss/ }).click();
  await page.getByRole('button', { name: 'Raten' }).click();
  await expect(page.getByRole('heading', { name: 'Richtig geraten!' })).toBeVisible();
  await expect(page.getByText('Gelöst in 1 Versuch.')).toBeVisible();
});
