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

test('the selected variant wraps inside the native control and clears on a new guess', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  const search = page.getByRole('combobox', { name: 'Dein Tipp' });
  await search.fill('Skelettbogenschütze');
  await search.press('Enter');
  const select = page.getByRole('combobox', { name: 'Variante' });
  const value = page.locator('#selected-variant');
  const option = select.locator('option').filter({ hasText: /Level 30.*Goldene Hügel/ });
  await select.selectOption(await option.getAttribute('value'));
  await expect(value).toHaveText(await option.innerText());
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await value.boundingBox()).toEqual(await select.boundingBox());
    const layout = await value.evaluate(el => {
      const text = document.createRange();
      text.selectNodeContents(el);
      return {
        fits: el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
        wraps: text.getClientRects().length > 1,
      };
    });
    expect(layout).toEqual({ fits: true, wraps: width < 400 });
  }
  await select.press('ArrowDown');
  await expect(value).toHaveText(await select.locator('option:checked').innerText());
  await search.fill('Königskrabbe');
  await search.press('Enter');
  await expect(select).toBeFocused();
  await expect(value).toBeEmpty();
  await expect(value).toBeHidden();
});
