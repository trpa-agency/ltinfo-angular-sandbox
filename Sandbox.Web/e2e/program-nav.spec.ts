// The side navigation of a program page: every program and indicator page in the page's
// category. On a wide screen it is a rail beside the page that stays in view; below 64rem the
// same list folds into a button that says how many pages the topic has. It lists one category,
// not all 15: the rail that listed every category on every page is not back.
import type { Locator, Page } from '@playwright/test';

import { expect, seed, test } from './support';

const nav = (page: Page): Locator => page.locator('app-program-nav');
const rail = (page: Page): Locator => nav(page).locator('.pnav__rail');
const button = (page: Page): Locator => nav(page).locator('summary');
const panel = (page: Page): Locator => nav(page).locator('.pnav__panel');
const current = (page: Page): Locator => nav(page).locator('.pnav__link[aria-current="page"]');

test.describe('Program page side navigation', () => {
  // The default test window is 1280 px wide, which is past the width the rail starts at.
  test('lists the pages of the current category beside the page, with the current one marked', async ({ page }) => {
    await page.goto(`/programs/${seed.pollutants.id}`);
    await expect(nav(page).getByRole('navigation', { name: 'Programs in this topic' })).toBeVisible();
    await expect(rail(page)).toBeVisible();
    await expect(button(page)).toHaveCount(0);
    await expect(rail(page).locator('.pnav__link')).toHaveCount(seed.airQualityPrograms);
    await expect(current(page)).toHaveText(seed.pollutants.name);
    // The category is the list's heading and the way to its own page; every other topic is the home page.
    await expect(rail(page).locator('.pnav__topic')).toHaveText(seed.airQuality.name);
    await expect(rail(page).locator('.pnav__topic')).toHaveAttribute('href', `/category/${seed.airQuality.folder}`);
    await expect(rail(page).getByRole('link', { name: 'All topics' })).toHaveAttribute('href', /\/#categories$/);
  });

  test('sits to the left of the page and leaves it most of the width', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/programs/${seed.pollutants.id}`);
    await expect(page.locator('h1').first()).toHaveText(seed.pollutants.name);
    const railBox = (await nav(page).boundingBox())!;
    const mainBox = (await page.locator('.pd__main').boundingBox())!;
    expect(railBox.x + railBox.width).toBeLessThanOrEqual(mainBox.x);
    expect(mainBox.width).toBeGreaterThan(railBox.width * 3);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  test('stays in view while the page scrolls', async ({ page }) => {
    await page.goto(`/programs/${seed.pollutants.id}`);
    await expect(current(page)).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
    await expect(current(page)).toBeInViewport();
    // Under the site's sticky nav row, not behind it.
    const navRow = (await page.locator('.app-nav').boundingBox())!;
    const railBox = (await nav(page).boundingBox())!;
    expect(railBox.y).toBeGreaterThanOrEqual(navRow.y + navRow.height);
  });

  test('moving to a sibling marks the new program and keeps the rail in place', async ({ page }) => {
    await page.goto(`/programs/${seed.pollutants.id}`);
    const { neighbor, neighborId } = seed.pollutants;
    await rail(page).getByRole('link', { name: neighbor, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/programs/${neighborId}$`));
    await expect(page.locator('h1').first()).toHaveText(neighbor);
    await expect(current(page)).toHaveText(neighbor);
    await expect(rail(page).locator('.pnav__link')).toHaveCount(seed.airQualityPrograms);
  });

  test('the links are in the tab order before the page, the category first', async ({ page }) => {
    await page.goto(`/programs/${seed.pollutants.id}`);
    await rail(page).locator('.pnav__topic').focus();
    await page.keyboard.press('Tab');
    await expect(rail(page).locator('.pnav__link').first()).toBeFocused();
  });

  test('a combined page shows in its category once, and the pages it took in are gone from the list', async ({ page }) => {
    const { id, name } = seed.transit;
    await page.goto(`/programs/${id}`);
    await expect(current(page)).toHaveText(name);
    await expect(rail(page).getByRole('link', { name: 'Transit Ridership', exact: true })).toHaveCount(0);
  });

  test('lists the sections of the page on screen under its own link, chart groups set in', async ({ page }) => {
    const { id, name, outline, headings } = seed.demographics;
    await page.goto(`/programs/${id}`);
    await expect(page.locator('h1').first()).toHaveText(name);
    const list = rail(page).getByRole('list', { name: 'On this page' });
    await expect(list.getByRole('link')).toHaveText([...outline]);
    await expect(list.locator('.pnav__jump--group')).toHaveText([...headings]);
    // It belongs to the current page: no other page in the rail carries one.
    await expect(rail(page).getByRole('list', { name: 'On this page' })).toHaveCount(1);
  });

  test('a section picked from the list comes to the top, clear of the sticky nav row', async ({ page }) => {
    const { id, name } = seed.demographics;
    await page.goto(`/programs/${id}`);
    await expect(page.locator('h1').first()).toHaveText(name);
    await rail(page).getByRole('link', { name: 'About This Program', exact: true }).click();
    const section = page.locator('app-band[data-section="about"] section');
    await expect(section).toBeInViewport();
    await expect(section).toBeFocused();
    await expect(page).toHaveURL(/#section-about-this-program$/);
    const navRow = (await page.locator('.app-nav').boundingBox())!;
    await expect.poll(async () => (await section.boundingBox())!.y).toBeGreaterThanOrEqual(navRow.y + navRow.height);
  });

  test('a page of one section has no list of its own sections', async ({ page }) => {
    const [placeholder] = seed.placeholders;
    await page.goto(`/programs/${placeholder.id}`);
    await expect(page.locator('h1').first()).toHaveText(placeholder.name);
    await expect(rail(page).getByRole('list', { name: 'On this page' })).toHaveCount(0);
  });

  test.describe('at 800 px wide', () => {
    test.use({ viewport: { width: 800, height: 900 } });

    test('folds into a button above the page that says how many programs the topic has', async ({ page }) => {
      await page.goto(`/programs/${seed.pollutants.id}`);
      await expect(rail(page)).toHaveCount(0);
      // The button names the topic, so it says where its list leads before it is opened.
      await expect(button(page)).toHaveText(`${seed.airQuality.name}: ${seed.airQualityPrograms} programs`);
      await expect(panel(page)).toBeHidden();
      await button(page).click();
      await expect(panel(page).locator('.pnav__topic')).toHaveText(seed.airQuality.name);
      await expect(panel(page).locator('.pnav__link')).toHaveCount(seed.airQualityPrograms);
      await expect(current(page)).toHaveText(seed.pollutants.name);
    });

    test('moving to a sibling closes the list', async ({ page }) => {
      await page.goto(`/programs/${seed.pollutants.id}`);
      await button(page).click();
      const { neighbor, neighborId } = seed.pollutants;
      await panel(page).getByRole('link', { name: neighbor, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/programs/${neighborId}$`));
      await expect(page.locator('h1').first()).toHaveText(neighbor);
      await expect(panel(page)).toBeHidden();
    });

    test('every row of the open list is tall enough to hit with a finger', async ({ page }) => {
      await page.goto(`/programs/${seed.demographics.id}`);
      await button(page).click();
      const rows = panel(page).locator('a');
      await expect(rows.first()).toBeVisible();
      for (const box of await rows.evaluateAll((links) => links.map((link) => link.getBoundingClientRect().height))) {
        expect(box).toBeGreaterThanOrEqual(44);
      }
    });

    test('a section picked from the open list closes it and comes to the top', async ({ page }) => {
      await page.goto(`/programs/${seed.demographics.id}`);
      await expect(page.locator('h1').first()).toHaveText(seed.demographics.name);
      await button(page).click();
      await panel(page).getByRole('link', { name: 'About This Program', exact: true }).click();
      await expect(panel(page)).toBeHidden();
      await expect(page.locator('app-band[data-section="about"] section')).toBeInViewport();
    });

    test('works from the keyboard: Enter opens it, and the links are in the tab order', async ({ page }) => {
      await page.goto(`/programs/${seed.pollutants.id}`);
      await button(page).focus();
      await page.keyboard.press('Enter');
      await expect(panel(page)).toBeVisible();
      await page.keyboard.press('Tab');
      await expect(panel(page).locator('.pnav__topic')).toBeFocused();
    });
  });

  test.describe('at 375 px wide', () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test('the button takes the row, and the open list fits the screen', async ({ page }) => {
      await page.goto(`/programs/${seed.pollutants.id}`);
      await button(page).click();
      await expect(current(page)).toBeVisible();
      const box = await panel(page).boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(375);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
    });
  });
});
