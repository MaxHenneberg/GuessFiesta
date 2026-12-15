import { expect, test } from '@playwright/test';

test('the hero loads only the current puzzle emblem on entry, switch and reload', async ({ page }) => {
  const icons = [];
  page.on('request', request => {
    if (request.url().endsWith('.svg')) icons.push(request.url());
  });

  async function check(category) {
    const emblem = page.locator('#category-emblem');
    const url = new URL('src/' + category + '.svg', page.url()).href;
    await expect(emblem).toHaveAttribute('src', url);
    await expect(emblem).toHaveAttribute('alt', '');
    await emblem.evaluate(image => image.decode());
    expect(icons.splice(0)).toEqual([url]);
  }

  await page.goto('./?kategorie=gebiete');
  await check('gebiete');
  await page.getByRole('link', { name: 'Monster', exact: true }).click();
  await check('monster');
  await page.reload();
  await check('monster');
  await page.getByRole('link', { name: 'Gebiete', exact: true }).click();
  await check('gebiete');
  await page.reload();
  await check('gebiete');
});

test('both emblems stay inside the hero and clear the date, heading and description', async ({ page }) => {
  for (const category of ['monster', 'gebiete']) {
    await page.goto('./?kategorie=' + category);
    await page.locator('#category-emblem').evaluate(image => image.decode());
    for (const width of [320, 390, 580, 581, 768, 919, 920, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const layout = await page.locator('.intro').evaluate(hero => {
        const bounds = hero.getBoundingClientRect();
        const icon = hero.querySelector('#category-emblem').getBoundingClientRect();
        const overlaps = [...hero.querySelectorAll('#category, #page-title, #description, .date-label')]
          .filter(element => {
            const rect = element.getBoundingClientRect();
            return rect.right > icon.left && rect.left < icon.right &&
              rect.bottom > icon.top && rect.top < icon.bottom;
          });
        return {
          contained: icon.left >= bounds.left && icon.right <= bounds.right &&
            icon.top >= bounds.top && icon.bottom <= bounds.bottom,
          overlaps: overlaps.map(element => element.id || element.className),
        };
      });
      expect(layout, category + ' at ' + width).toEqual({ contained: true, overlaps: [] });
    }
  }
});
