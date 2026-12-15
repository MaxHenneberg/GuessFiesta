import { expect, test } from '@playwright/test';

test('the title bar opens the current puzzle instructions by keyboard', async ({ page }) => {
  for (const [tab, rules] of [['Monster', '#monster-rules'], ['Gebiete', '#area-rules']]) {
    await page.goto('./?kategorie=' + tab.toLowerCase());
    await expect(page.getByRole('link', { name: tab, exact: true })).toHaveAttribute('aria-current', 'page');
    const help = page.getByRole('button', { name: 'Hinweise anzeigen' });
    await expect(page.locator(rules)).toBeHidden();
    await help.focus();
    await help.press('Enter');
    await expect(page.locator(rules)).toBeVisible();
    const summary = page.locator('#rules summary');
    await expect(summary).toBeFocused();
    await expect(summary).toBeInViewport();
    await summary.press('Space');
    await expect(page.locator(rules)).toBeHidden();
  }
});

test('validation stays clear of suggestions and window controls fit at narrow widths', async ({ page }) => {
  await page.goto('./');
  const search = page.getByRole('combobox', { name: 'Dein Tipp' });
  await search.fill('Skelettbogensch');
  await search.press('Enter');
  const message = page.locator('#search-message');
  await expect(message).toHaveText('Wähle ein Monster aus den Vorschlägen.');
  const suggestions = page.getByRole('listbox');
  await expect(suggestions).toBeVisible();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const bounds = await message.boundingBox();
    expect((await suggestions.boundingBox()).y).toBeGreaterThanOrEqual(bounds.y + bounds.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await expect(page.getByRole('button', { name: 'Raten' })).toBeInViewport({ ratio: 1 });
  }
  await search.press('ArrowDown');
  await search.press('Enter');
  await expect(page.getByRole('combobox', { name: 'Variante' })).toBeFocused();
  await expect(message).toBeEmpty();
});
