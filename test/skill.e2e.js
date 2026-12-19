import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-15T12:00:00Z'));
  // Keep the pipeline independent of the CDN. Exercise image decoding and failure.
  await page.route('https://static.wikia.nocookie.net/**', route =>
    route.request().url().includes('Magiegeschoss') ? route.abort() :
      route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="34" height="34"><path fill="gold" d="M0 0H34V34Z"/><circle fill="red" cx="16" cy="16" r="7"/></svg>' }));
});

test('skill search, images, passive exclusion and daily persistence', async ({ page }) => {
  await page.goto('./?kategorie=skill');
  await expect(page.getByRole('heading', { name: 'Der Skill des Tages' })).toBeVisible();
  const search = page.getByPlaceholder('Skillname');
  await search.fill('xyz');
  await search.press('Enter');
  await expect(page.locator('#search-message')).toHaveText('Kein passender Skill gefunden.');
  await search.fill('dreifa');
  await search.press('ArrowDown');
  await search.press('Enter');
  await expect(search).toHaveValue('Dreifachschlag');
  await search.press('Enter');
  const icon = page.getByRole('img', { name: 'Symbol von Dreifachschlag' });
  await expect(icon).toBeVisible();
  await expect(icon).toHaveAttribute('src', /Dreifachschlag_%2801%29\.png/);
  const last = page.locator('#guess-rows tr').first();
  await expect(last.locator('.cell-value')).toHaveText(['Krieger', 'Einzelziel', '3', '5 s']);
  await search.fill('Knochenhobel');
  await search.press('Enter');
  await expect(last.locator('.guess-name')).toHaveText('Knochenhobel');
  await search.fill('Knochenhobel');
  await search.press('Enter');
  await expect(page.locator('#search-message')).toHaveText('Diesen Skill hast du bereits geraten.');
  await search.fill('Magiegeschoss');
  await search.press('Enter');
  await expect(last.locator('.cell-value').last()).toHaveText('1,8 s');
  await expect(last.locator('img')).toHaveCount(0);
  await expect(last.getByRole('img', { name: 'Kein Bild verfügbar' })).toBeVisible();
  await search.fill('Rueckendeckung');
  await search.press('Enter');
  await expect(page.locator('#search-message')).toHaveText('Kein passender Skill gefunden.');
  await search.fill('Legels Segen');
  await search.press('Enter');
  await expect(last.locator('.cell-value')).toHaveText(['Priester', 'Gruppe', '135', '180 s']);
  await expect(last.getByRole('img', { name: 'Kein Bild verfügbar' })).toBeVisible();
  await page.getByRole('link', { name: 'Monster', exact: true }).click();
  await expect(page.getByPlaceholder('Monstername')).toBeEnabled();
  await expect(page.locator('#attempt-count')).toHaveText('0 / 6');
  await page.getByRole('link', { name: 'Skill', exact: true }).click();
  await expect(page.locator('#attempt-count')).toHaveText('4 / 6');
  await search.fill('Befehl des Killers');
  await search.press('Enter');
  await expect(page.locator('#win-summary img')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Gelöst in 5 Versuchen.')).toBeVisible();
  await page.clock.setFixedTime(new Date('2026-12-15T23:00:00Z'));
  await page.reload();
  await expect(search).toBeEnabled();
  await expect(page.locator('#attempt-count')).toHaveText('0 / 6');
});

test('a different skill with equal values does not win and the result page retains the category', async ({ page }) => {
  await page.route('**/src/result-config.js', route =>
    route.fulfill({ contentType: 'text/javascript', body: 'export const shareEndpoint = "";' }));
  await page.clock.setFixedTime(new Date('2026-05-05T12:00:00Z'));
  await page.goto('./?kategorie=skill');
  const search = page.getByPlaceholder('Skillname');
  await search.fill('Läuterung');
  await search.press('Enter');
  await expect(page.locator('#guess-rows .match')).toHaveCount(4);
  await expect(page.locator('#same-hints')).toBeVisible();
  await search.fill('Säuberung');
  await search.press('Enter');
  await expect(page.locator('#same-hints')).toBeHidden();
  await expect(page.locator('#win-summary')).toContainText('Säuberung');
  const share = new URL(await page.locator('#share-twitter').getAttribute('href'));
  expect(share.searchParams.get('text')).toContain('GuessFiesta · Skill');
  const url = share.searchParams.get('url');
  expect(url).toBe(await page.locator('#share-fallback-link').inputValue());
  expect(url).toContain('ergebnis/skill-w2.html?r=v2.2026-05-05.wff.11judaw.1sg429f');
  await page.goto(url);
  await page.locator('.result-heading').filter({ hasText: 'Details' }).click();
  await expect(page.getByRole('columnheader')).toHaveText(['Tipp', 'Klasse', 'Zielart', 'Lernlevel', 'Abklingzeit']);
  await expect(page.locator('.result-table tbody th .shared-guess')).toHaveText(['Läuterung', 'Säuberung']);
  await page.getByRole('link', { name: 'Selbst spielen' }).click();
  await expect(page.locator('#win-summary')).toContainText('Säuberung');
});

test('Discord and X share the same Skill result on the configured service', async ({ page }) => {
  await page.route('**/src/result-config.js', route =>
    route.fulfill({ contentType: 'text/javascript', body: 'export const shareEndpoint = "https://result.example.test/";' }));
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async value => { window.copiedShare = value; } },
  }));
  await page.goto('./?kategorie=skill');
  const search = page.getByPlaceholder('Skillname');
  await search.fill('Befehl des Killers');
  await search.press('Enter');
  await page.getByRole('button', { name: 'Discord-Link kopieren' }).click();
  const link = await page.evaluate(() => window.copiedShare);
  expect(link).toBe('https://result.example.test/?p=1&kategorie=skill&r=v2.2026-12-15.wf.yn8nk4&card=5&hinweis=zielart&streak=1&tier=1');
  const share = new URL(await page.locator('#share-twitter').getAttribute('href'));
  expect(share.searchParams.get('text')).toContain('GuessFiesta · Skill');
  expect(share.searchParams.get('url')).toBe(link);
});

test('the actual icon gets sharper only on new guesses and resets on the next Berlin day', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const target = page.waitForRequest(/Befehl_des_Killers_.*\.png/);
  await page.goto('./?kategorie=skill');
  await target;
  const clue = page.locator('#skill-clue canvas');
  const search = page.getByPlaceholder('Skillname');
  await expect(clue).toBeVisible();
  await expect(clue).toHaveAccessibleName('Verpixeltes Skill-Symbol, Stufe 1 von 6');
  await expect(clue).toHaveAttribute('width', '4');
  await expect(clue).toHaveCSS('image-rendering', 'pixelated');
  await expect(page.locator('.intro')).not.toContainText('Befehl des Killers');
  let previous = await clue.screenshot();
  for (const [name, size] of [
    ['xyz', 4], ['Schlachtruf', 6], ['Schlachtruf', 6], ['Knochenhobel', 9],
    ['Todeshieb', 14], ['Dipper', 21], ['Freigeben', 34], ['Legels Segen', 34],
  ]) {
    const changed = Number(await clue.getAttribute('width')) !== size;
    await search.fill(name);
    await search.press('Enter');
    await expect(clue).toHaveAttribute('width', String(size));
    const current = await clue.screenshot();
    expect(current.equals(previous)).toBe(!changed);
    previous = current;
    if (size === 9) {
      await page.reload();
      await expect(clue).toBeVisible();
      await expect(clue).toHaveAttribute('width', '9');
      await expect(page.locator('.clue-progress .lit')).toHaveCount(3);
    }
  }
  await expect(clue).toHaveAccessibleName('Skill-Symbol vollständig aufgedeckt');
  await expect(clue).toHaveCSS('image-rendering', 'auto');
  await expect(page.locator('#win-summary')).toContainText('Befehl des Killers');
  await expect(page.locator('#skill')).toContainText('Gescheitert');
  await expect(search).toBeHidden();
  await page.clock.setFixedTime(new Date('2026-12-15T23:00:00Z'));
  await page.reload();
  await expect(clue).toHaveAccessibleName('Verpixeltes Skill-Symbol, Stufe 1 von 6');
  await expect(clue).toHaveAttribute('width', '4');
  await expect(page.locator('#skill')).toHaveText('Skill');
  await search.fill('Dipper');
  await search.press('Enter');
  await expect(clue).toHaveAttribute('width', '34');
  await page.reload();
  await expect(clue).toHaveAccessibleName('Skill-Symbol vollständig aufgedeckt');
  await expect(clue).toHaveAttribute('width', '34');
});

test('a failed hint image leaves the same skill playable', async ({ page }) => {
  await page.route(/Befehl_des_Killers_.*\.png/, route => route.abort());
  await page.goto('./?kategorie=skill');
  await expect(page.locator('#description')).toContainText('nicht verfügbar');
  await expect(page.locator('#description')).toContainText('Zielart');
  await expect(page.locator('#skill-clue')).toBeHidden();
  const search = page.getByPlaceholder('Skillname');
  await search.fill('Befehl des Killers');
  await search.press('Enter');
  await expect(page.locator('#win-summary')).toContainText('Befehl des Killers');
});

test('target types match without arrows and newly shared games keep this hint on Pages', async ({ page }) => {
  await page.route('**/src/result-config.js', route =>
    route.fulfill({ contentType: 'text/javascript', body: 'export const shareEndpoint = "";' }));
  await page.goto('./?kategorie=skill');
  await page.getByRole('button', { name: 'Hinweise anzeigen' }).click();
  await expect(page.locator('#skill-rules')).toContainText('Zielart');
  await page.locator('#rules summary').click();
  const search = page.getByPlaceholder('Skillname');
  for (const [name, type, message] of [
    ['Brutaler Hieb', 'Fläche', 'Abweichend'],
    ['Schnelligkeit der Natur', 'Selbst', 'Abweichend'],
    ['Legels Segen', 'Gruppe', 'Abweichend'],
    ['Beschwören', 'Beschwörung', 'Abweichend'],
    ['Dreifachschlag', 'Einzelziel', 'Stimmt'],
    ['Befehl des Killers', 'Einzelziel', 'Stimmt'],
  ]) {
    await search.fill(name);
    await search.press('Enter');
    const cell = page.locator('#guess-rows tr').first().locator('td').nth(1);
    await expect(cell.locator('.cell-label')).toHaveText('Zielart');
    await expect(cell.locator('.cell-value')).toHaveText(type);
    await expect(cell.locator('.cell-hint')).toContainText(message);
    await expect(cell).not.toContainText(/[↑↓]/);
  }
  const link = new URL(await page.locator('#share-fallback-link').inputValue());
  expect(link.origin).toBe(new URL(page.url()).origin);
  expect(link.searchParams.get('hinweis')).toBe('zielart');
  await page.goto(link.href);
  await expect(page.locator('.result-table thead th').nth(2)).toHaveText('Zielart');
  const hints = page.locator('.result-table tbody tr td:nth-child(3) .sr-only');
  await expect(hints).toHaveText(['Abweichend', 'Abweichend', 'Abweichend', 'Abweichend', 'Stimmt', 'Stimmt']);
  await page.goto('ergebnis/skill.html?r=v1.2026-12-15.0f');
  await expect(page.locator('.result-table thead th').nth(2)).toHaveText('Buchstaben');
});

test('unavailable skill data does not silently start a monster round', async ({ page }) => {
  await page.route('**/data/skills.csv', route => route.fulfill({ status: 503 }));
  await page.goto('./?kategorie=skill');
  await expect(page.locator('#search-message')).toContainText('Skilldaten konnten nicht geladen werden.');
  await expect(page.getByPlaceholder('Skillname')).toBeDisabled();
});
