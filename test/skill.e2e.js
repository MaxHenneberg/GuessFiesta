import { expect, test } from '@playwright/test';

async function openSkill(page, date = '2026-12-18') {
  await page.clock.setFixedTime(new Date(date + 'T12:00:00Z'));
  await page.goto('./');
  await page.getByRole('link', { name: 'Skill', exact: true }).click();
  await expect(page.getByPlaceholder('Skillname')).toBeEnabled();
  await expect(page.getByRole('link', { name: 'Skill', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#skill-hint')).toHaveAttribute('aria-label', /Verpixeltes/);
}

async function guess(page, name) {
  const input = page.getByPlaceholder('Skillname');
  await input.fill(name);
  await input.press('Enter');
}

test('the clue clears in five steps, survives reload and ignores invalid and repeated entries', async ({ page }) => {
  await openSkill(page);
  const clue = page.locator('#skill-hint');
  const pixels = () => clue.evaluate(canvas => canvas.toDataURL());
  await expect(clue).toHaveAttribute('width', '4');
  await expect(page.locator('body')).not.toContainText('Magieexplosion');
  const start = await pixels();
  await guess(page, 'unbekannt');
  await expect(page.locator('#search-message')).toHaveText('Kein passender Skill gefunden.');
  expect(await pixels()).toBe(start);
  const input = page.getByPlaceholder('Skillname');
  await input.fill('Magiegesch');
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(input).toHaveValue('Magiegeschoss');
  await input.press('Enter');
  await expect(clue).toHaveAttribute('width', '7');
  const first = await pixels();
  expect(first).not.toBe(start);
  const row = page.locator('#guess-rows tr').first();
  await expect(row.locator('.cell-value')).toHaveText(['Magier', 'Aktiv', '1', '1,8 s']);
  await expect(row.locator('td.higher')).toHaveCount(2);
  await guess(page, 'Magiegeschoss');
  await expect(page.locator('#search-message')).toHaveText('Diesen Skill hast du bereits geraten.');
  await page.reload();
  await expect(clue).toHaveAttribute('width', '7');
  expect(await pixels()).toBe(first);
  for (const [name, size] of [['Feuerball', 12], ['Heilung', 20], ['Flinkheit', 36], ['Brutaler Hieb', 256]]) {
    await guess(page, name);
    await expect(clue).toHaveAttribute('width', String(size));
    if (name === 'Feuerball') await expect(row.locator('td.lower')).toHaveCount(2);
    if (name === 'Flinkheit') await expect(row.locator('.cell-value')).toHaveText(['Jäger', 'Passiv', '13', 'Keine']);
  }
  await expect(clue).toHaveAttribute('aria-label', /vollständig/);
  const clear = await pixels();
  await guess(page, 'Training: Axtkampf');
  await expect(row).toContainText('Axtkampf-Meisterschaft');
  expect(await pixels()).toBe(clear);
  await page.getByRole('link', { name: 'Monster', exact: true }).click();
  await expect(page.locator('#attempt-count')).toHaveText('0 Versuche');
  await page.getByRole('link', { name: 'Skill', exact: true }).click();
  await expect(page.locator('#attempt-count')).toHaveText('6 Versuche');
  await page.clock.setFixedTime(new Date('2026-12-18T23:00:00Z'));
  await page.reload();
  await expect(page.locator('#attempt-count')).toHaveText('0 Versuche');
  await expect(clue).toHaveAttribute('aria-label', /Hinweis 1/);
});

test('variants, passive abilities, keyboard help, early reveal and spoiler-free worker sharing', async ({ page }) => {
  await page.route('**/src/result-config.js', route => route.fulfill({
    contentType: 'text/javascript', body: 'export const shareEndpoint = "https://results.example/";',
  }));
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async value => { window.copiedShare = value; } },
  }));
  await openSkill(page, '2026-01-10');
  await page.locator('#show-rules').press('Enter');
  await expect(page.locator('#skill-rules')).toContainText('fünf Fehlversuchen');
  await page.locator('#rules summary').press('Space');
  await guess(page, 'Rueckendeckung');
  const select = page.getByRole('combobox', { name: 'Variante' });
  await expect(select.locator('option')).toHaveCount(4);
  await select.selectOption('BackgroundDefenseJ');
  await page.getByRole('button', { name: 'Raten' }).click();
  await expect(page.locator('#skill-hint')).toHaveAttribute('width', '256');
  await expect(page.locator('#win')).toContainText('Gelöst in 1 Versuch.');
  await page.reload();
  await page.locator('#copy-discord').click();
  const link = await page.evaluate(() => window.copiedShare);
  expect(link).toBe('https://results.example/?p=1&kategorie=skill&r=v1.2026-01-10.f&card=4');
  const intent = new URL(await page.locator('#share-twitter').getAttribute('href'));
  expect(intent.searchParams.get('url')).toBe(link);
  expect(intent.searchParams.get('text')).toContain('GuessFiesta · Skill');
  expect(intent.searchParams.get('text')).not.toContain('Rückendeckung');
});

test('a different skill can have four matches and still needs another guess', async ({ page }) => {
  await page.route('**/src/result-config.js', route => route.fulfill({
    contentType: 'text/javascript', body: 'export const shareEndpoint = "";',
  }));
  await openSkill(page, '2026-03-23');
  await guess(page, 'Hagel');
  await expect(page.locator('#same-hints')).toBeVisible();
  await expect(page.locator('#win')).toBeHidden();
  await guess(page, 'Tomahawk');
  await expect(page.locator('#same-hints')).toBeHidden();
  const href = await page.locator('#share-fallback-link').inputValue();
  expect(href).toBe(new URL('ergebnis/skill.html?r=v1.2026-03-23.ff', page.url()).href);
  await page.goto(href);
  await expect(page.getByRole('columnheader')).toHaveText(['Tipp', 'Klasse', 'Art', 'Lernlevel', 'Abklingzeit']);
  await expect(page.locator('body')).not.toContainText('Tomahawk');
  await page.setViewportSize({ width: 320, height: 720 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('.result-action').click();
  await expect(page.locator('#win')).toContainText('Gelöst in 2 Versuchen.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
