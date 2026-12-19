import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', route => route.abort());
});

async function guess(page, name) {
  const field = page.locator('#monster-search');
  await field.fill(name);
  await field.press('Enter');
}

test('only the first completion counts, even across tabs, categories and reloads', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-04-06T12:00Z'));
  await page.goto('./');
  const count = page.locator('#streak-count');
  await guess(page, 'Magmaton');
  await expect(count).toHaveText('0');
  await expect(page.locator('#streak')).toHaveAttribute('data-tier', '0');
  const other = await page.context().newPage();
  await other.route('https://**', route => route.abort());
  await other.goto('./?kategorie=gebiete');
  await expect(other.locator('#monster-search')).toBeEnabled();
  await guess(page, 'Schnecke');
  await expect(count).toHaveText('1');
  await expect(other.locator('#streak-count')).toHaveText('1');
  await expect(other.locator('#streak')).toHaveAccessibleName(/Feuer · 1 von 4/);
  await expect(page.locator('#streak-reward')).toContainText('1 Tag in Serie');
  await page.reload();
  await expect(count).toHaveText('1');
  await page.locator('#npc').click();
  for (let i = 0; i < 3; i++) {
    await page.locator('[data-cell="D4"]').click();
    await page.locator('#npc-submit').click();
    if (i < 2) await page.locator('#npc-next').click();
  }
  await expect(count).toHaveText('1');
  await expect(page.locator('#share-preview')).toContainText('2 Kategorien');
  await expect(page.locator('#streak-reward')).toContainText('Gold · 2 von 4');
  await expect(other.locator('#streak')).toHaveAccessibleName(/Gold · 2 von 4/);
});

test('all four tiers update an open dialog, survive reload and move into the weekly history', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-04-06T12:00Z'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?kategorie=npc');
  const streak = page.locator('#streak');
  const dialog = page.locator('#streak-dialog');
  await expect(streak).toHaveAccessibleName(/0 von 4/);
  for (let i = 0; i < 3; i++) {
    await page.locator('[data-cell="D4"]').click();
    await page.locator('#npc-submit').click();
    if (i < 2) {
      await expect(streak).toHaveAttribute('data-tier', '0');
      await page.locator('#npc-next').click();
    }
  }
  await expect(streak).toHaveAccessibleName(/Feuer · 1 von 4/);
  await streak.press('Enter');
  const other = await page.context().newPage();
  await other.route('https://**', route => route.abort());
  await other.goto('./');
  // Storage events deliver saved rounds to the still-open NPC tab.
  for (const [category, name, tier] of [['skill', 'Gold', 2], ['monster', 'Emerald', 3], ['gebiete', 'Diamond', 4]]) {
    await other.evaluate(async category => {
      const { roundKey, loadPuzzle } = await import('./src/round.js');
      const date = '2026-04-06';
      const { answer } = await loadPuzzle(category, date);
      localStorage.setItem(roundKey(category, date), JSON.stringify([answer.id]));
    }, category);
    await expect(dialog.locator('#streak-progress')).toHaveText(name + ' · ' + tier + ' von 4 Kategorien');
    await expect(dialog.locator('#streak-levels [aria-current="true"]')).toContainText(name);
    await expect(dialog.locator('.streak-hero use')).toHaveAttribute('href', '#flame-' + tier);
    await expect(streak.locator('svg > use')).toHaveAttribute('href', '#flame-' + tier);
    await expect(page.locator('#streak-count')).toHaveText('1');
    await expect(page.locator('#streak-reward')).toContainText(name);
    expect(await streak.locator('svg').evaluate(el => el.getAnimations().length)).toBe(0);
  }
  await page.setViewportSize({ width: 320, height: 465 });
  const body = dialog.locator('.streak-body');
  expect(await body.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await body.press('End');
  await expect(dialog.locator('#streak-storage')).toBeInViewport();
  await expect(dialog.getByRole('button', { name: 'Schließen' })).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(streak).toBeFocused();
  await page.route('**/data/skills.csv', route => route.fulfill({ status: 503 }));
  await page.reload();
  await expect(page.locator('#share-preview')).toContainText('3 Kategorien');
  await expect(streak).toHaveAccessibleName(/Diamond · 4 von 4/);
  await page.clock.setFixedTime(new Date('2026-04-07T12:00Z'));
  await page.reload();
  await expect(streak).toHaveAccessibleName(/1 Tag · Heute noch offen · 0 von 4/);
  await streak.click();
  await expect(dialog.locator('#streak-week li').nth(5)).toHaveAccessibleName(/Diamond/);
});

test('legacy flags keep day credit and only verified rounds supply missing tiers', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-04-06T12:00Z'));
  await page.goto('./');
  await page.evaluate(async () => {
    const { roundKey, loadPuzzle } = await import('./src/round.js');
    for (const date of ['2026-04-04', '2026-04-05', '2026-04-06']) {
      localStorage.setItem(roundKey('streak', date), '1');
    }
    const date = '2026-04-05';
    for (const key of ['monster', 'skill']) {
      const { answer } = await loadPuzzle(key, date);
      localStorage.setItem(roundKey(key, date), JSON.stringify([answer.id]));
    }
    localStorage.setItem(roundKey('flame', date), 'monster,monster,unknown');
    localStorage.setItem(roundKey('gebiete', date), '["invalid"]');
  });
  await page.reload();
  await page.locator('#streak').click();
  await expect(page.locator('#streak-current')).toHaveText('3 Tage');
  await expect(page.locator('#streak-week .played[data-tier]')).toHaveCount(1);
  await expect(page.locator('#streak-week .played').nth(1)).toHaveAccessibleName(/Gold/);
  await expect(page.locator('#streak-week .played').first()).toHaveText(/✓/);
  await expect(page.locator('#streak-progress')).toHaveText('Flammenstufe unbekannt');
  await expect(page.locator('#streak')).not.toHaveClass(/earned/);
});

test('past completions migrate, missed days are protected, and incomplete or unrelated data is ignored', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-03-30T12:00Z'));
  await page.goto('./');
  await page.evaluate(async () => {
    const { loadPuzzle, roundKey } = await import('./src/round.js');
    for (let day = 22; day <= 29; day++) {
      const date = '2026-03-' + day;
      const key = day % 2 ? 'skill' : 'gebiete';
      const { entries, answer } = await loadPuzzle(key, date);
      const misses = entries.filter(entry => entry.id !== answer.id).slice(0, 6).map(entry => entry.id);
      const guesses = day === 29 ? misses.slice(0, 5) : day === 28 ? misses : [answer.id];
      localStorage.setItem(roundKey(key, date), JSON.stringify(guesses));
    }
    localStorage.setItem('guessfiesta:v1:streak:2026-03-29', '1');
    localStorage.setItem(roundKey('monster', '2026-03-29'), '["bogus"]');
    localStorage.setItem(roundKey('npc', '2026-03-29'), '{');
  });
  let requests = 0;
  page.on('request', request => { if (request.url().endsWith('skills.csv')) requests++; });
  await page.reload();
  const streak = page.locator('#streak');
  await expect(streak).toHaveAccessibleName(/7 Tage · Heute noch offen/);
  await page.setViewportSize({ width: 320, height: 520 });
  await streak.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('li.protected')).toHaveCount(1);
  await expect(dialog.locator('li.played')).toHaveCount(5);
  await expect(dialog.locator('#streak-best')).toHaveText('Rekord · 7 Tage');
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await dialog.locator('#streak-week').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(streak).toBeFocused();
  await page.reload();
  await expect(streak).toHaveAccessibleName(/7 Tage/);
  await expect(page.locator('#monster-search')).toBeEnabled();
  expect(requests).toBe(1);
});

test('an open tab rolls over at Berlin midnight and a failed round still earns a day', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-04-06T21:59:00Z') });
  await page.goto('./');
  for (const name of ['Magmaton', 'Rhinofürst', 'Flammenmaulwurf', 'Riesiger Kaiman', 'Schatten', 'Lavavivi']) {
    await guess(page, name);
  }
  await expect(page.locator('#win-summary')).toContainText('Nicht gelöst');
  await expect(page.locator('#streak')).toHaveAccessibleName(/1 Tag · Heute geschafft/);
  await expect(page.locator('#streak')).toHaveAttribute('data-tier', '1');
  await page.clock.fastForward(61000);
  await expect(page.locator('#puzzle-date')).toHaveAttribute('datetime', '2026-04-07');
  await expect(page.locator('#streak')).toHaveAccessibleName(/1 Tag · Heute noch offen/);
  await expect(page.locator('#streak')).toHaveAttribute('data-tier', '0');
  await page.locator('#npc').click();
  for (let i = 0; i < 3; i++) {
    await page.locator('[data-cell="C3"]').click();
    await page.locator('#npc-submit').click();
    await expect(page.locator('#streak-count')).toHaveText(i === 2 ? '2' : '1');
    if (i < 2) await page.locator('#npc-next').click();
  }
});

test('storage restrictions do not block play or promise persistence', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-04-06T12:00Z'));
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new DOMException('Storage blocked', 'SecurityError'); },
  }));
  await page.goto('./');
  await guess(page, 'Schnecke');
  await expect(page.locator('#streak-reward')).toContainText('Nicht gespeichert');
  await page.locator('#streak').click();
  await expect(page.locator('#streak-storage')).toContainText('nur auf dieser Seite');
  await page.getByRole('button', { name: 'Schließen' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
});
