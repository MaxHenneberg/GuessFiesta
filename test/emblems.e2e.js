import { expect, test } from '@playwright/test';

// Avoid GPU rounding noise when comparing static SVG screenshots byte for byte.
test.use({ launchOptions: { executablePath: process.env.CHROME_BIN || undefined, args: ['--disable-gpu'] } });

test.beforeEach(async ({ page }) => {
  await page.route('https://{static.wikia.nocookie.net,corefiesta.to}/**', route =>
    route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="34" height="34"/>' }));
});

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
  await page.getByRole('link', { name: 'Skill', exact: true }).click();
  await check('skill');
  await page.getByRole('link', { name: 'NPCs', exact: true }).click();
  await check('npc');
});

test('all emblems stay inside the hero and clear the date, heading and description', async ({ page }) => {
  for (const category of ['monster', 'gebiete', 'skill', 'npc', 'taler']) {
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

test('emblems animate in place and stop when reduced motion is enabled, including live changes', async ({ page }) => {
  const icon = page.locator('#category-emblem');
  for (const category of ['monster', 'gebiete', 'skill', 'npc', 'taler']) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./?kategorie=' + category);

    const checkStill = async () => {
      await expect(icon).toHaveJSProperty('currentSrc', new URL('src/' + category + '-static.svg', page.url()).href);
      await icon.evaluate(image => image.decode());
      const still = await icon.screenshot();
      // Compare rendered frames. An SVG inside an img may ignore the page's media query.
      await page.waitForTimeout(420);
      expect((await icon.screenshot()).equals(still)).toBe(true);
    };

    await checkStill();
    const box = await icon.boundingBox();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(icon).toHaveJSProperty('currentSrc', new URL('src/' + category + '.svg', page.url()).href);
    await icon.evaluate(image => image.decode());
    const frame = await icon.screenshot();
    await expect.poll(async () => (await icon.screenshot()).equals(frame)).toBe(false);
    expect(await icon.boundingBox()).toEqual(box);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await checkStill();
    expect(await icon.boundingBox()).toEqual(box);
  }
});
