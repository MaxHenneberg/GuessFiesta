import { expect, test } from '@playwright/test';

test('all puzzle tabs work and unknown categories open Monster', async ({ page }) => {
  await page.goto('./?kategorie=unbekannt');
  const nav = page.getByRole('navigation', { name: 'Tagesrätsel' });
  await expect(nav.getByRole('link')).toHaveText(['Monster', 'Gebiete', 'NPCs', 'Skill', 'Taler']);
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Monster');
  await expect(page.getByPlaceholder('Monstername')).toBeEnabled();
  await nav.getByRole('link', { name: 'Gebiete' }).click();
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Gebiete');
  await expect(page.getByPlaceholder('Gebietsname')).toBeEnabled();
  await nav.getByRole('link', { name: 'NPCs' }).click();
  await expect(nav.locator('[aria-current="page"]')).toHaveText('NPCs');
  await expect(page.locator('#npc-grid button')).toHaveCount(100);
  await nav.getByRole('link', { name: 'Skill' }).click();
  await expect(nav.locator('[aria-current="page"]')).toHaveText('Skill');
  await expect(page.getByPlaceholder('Skillname')).toBeEnabled();
});

test('puzzle windows use desktop space while keeping the main controls in view', async ({ page }) => {
  for (const category of ['monster', 'gebiete', 'skill']) {
    await page.goto('./?kategorie=' + category);
    await expect(page.getByRole('combobox', { name: 'Dein Tipp' })).toBeEnabled();
    for (const [width, height] of [[1280, 720], [1440, 900], [1920, 1080], [2560, 1440]]) {
      await page.setViewportSize({ width, height });
      const frame = await page.locator('body').boundingBox();
      const panel = await page.locator('main').boundingBox();
      expect(panel.width).toBeGreaterThan(width * .9);
      expect(panel.y + panel.height - frame.y).toBeGreaterThan(height * .75);
      await expect(page.locator('#guess-button')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('#rules summary')).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
    await page.setViewportSize({ width: 3440, height: 1440 });
    const window = await page.locator('body').boundingBox();
    expect(window.width).toBeLessThan(2600);
    expect(window.x + window.width / 2).toBeCloseTo(1720);
  }
});

test('the title bar opens the current puzzle instructions by keyboard', async ({ page }) => {
  for (const [tab, rules] of [['Monster', '#monster-rules'], ['Gebiete', '#area-rules'], ['NPCs', '#npc-rules'], ['Skill', '#skill-rules'], ['Taler', '#taler-rules']]) {
    await page.goto('./?kategorie=' + (tab === 'NPCs' ? 'npc' : tab.toLowerCase()));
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
  await search.fill('Orkjäg');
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
  await search.fill('Orkjäger');
  await search.press('Enter');
  const select = page.getByRole('combobox', { name: 'Variante' });
  const value = page.locator('#selected-variant');
  const option = select.locator('option').filter({ hasText: /Level 69.*Kristallschloss/ });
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
  await select.press('ArrowUp');
  await expect(value).toContainText('Level 63');
  await expect(value).toHaveText(await select.locator('option:checked').innerText());
  await search.fill('Königskrabbe');
  await search.press('Enter');
  await expect(select).toBeFocused();
  await expect(value).toBeEmpty();
  await expect(value).toBeHidden();
});
