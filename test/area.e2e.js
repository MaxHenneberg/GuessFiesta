import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-08T12:00:00Z'));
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
  await expect(page.locator('#attempt-count')).toHaveText('0 Versuche');
  await page.getByRole('link', { name: 'Gebiete' }).click();
  await expect(page.locator('#attempt-count')).toHaveText('2 Versuche');
  await page.clock.setFixedTime(new Date('2026-12-08T23:00:00Z'));
  await page.reload();
  await expect(input).toBeEnabled();
  await expect(page.locator('#attempt-count')).toHaveText('0 Versuche');
});

test('winning, restoring and sharing an area round keeps category and hides the solution', async ({ page }) => {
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
  expect(link).toBe(new URL('ergebnis/gebiete.html?r=v1.2026-12-08.af', page.url()).href);
  await page.goto(link);
  await expect(page.getByRole('columnheader')).toHaveText(['Tipp', 'Typ', 'Level', 'Arten', 'Monster']);
  await expect(page.getByText(/Sandbucht|Nebelwald/)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('link', { name: 'Selbst spielen' }).click();
  await expect(page.getByText('Gelöst in 2 Versuchen.')).toBeVisible();
});

test('missing area data produces an actionable error', async ({ page }) => {
  await page.route('**/data/monster.csv', route => route.fulfill({ status: 503 }));
  await page.reload();
  await expect(page.locator('#search-message')).toBeVisible();
  await expect(page.locator('#search-message')).toHaveText('Gebietsdaten konnten nicht geladen werden. Lade die Seite erneut.');
  await expect(page.getByPlaceholder('Gebietsname')).toBeDisabled();
});
