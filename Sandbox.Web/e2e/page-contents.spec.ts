// "On this page" on the three long pages (shared/page-contents.ts): the Redesign Plan, the Data
// Model, and Proposed Programs run 12 to 19 screens. A rail beside the page on a wide screen, a
// row under the nav row on a narrow one; both stay in view and jump to a section.
import type { Locator, Page } from '@playwright/test';

import { expect, test } from './support';

/** Each page, the heading class its sections use, and something that shows it has loaded. */
const PAGES = [
  { name: 'Redesign Plan', path: '/project-plan', headings: '.plan__h2', loaded: '.tl__mark', sections: 10 },
  { name: 'Data Model', path: '/data-model', headings: '.dm-section__title', loaded: '.dm-path', sections: 5 },
  {
    name: 'Proposed Programs',
    path: '/proposed-programs',
    headings: '.pp__h2',
    loaded: '.ptable__table--programs tbody',
    sections: 3,
  },
] as const;

/** A row a finger can hit: 44 CSS pixels. */
const TOUCH_TARGET_PX = 44;

const contents = (page: Page): Locator => page.locator('app-page-contents');

async function open(page: Page, entry: (typeof PAGES)[number]): Promise<string[]> {
  await page.goto(entry.path);
  await expect(page.locator(entry.loaded).first()).toBeVisible();
  const headings = (await page.locator(entry.headings).allInnerTexts()).map((text) => text.trim());
  expect(headings).toHaveLength(entry.sections);
  return headings;
}

test.describe('On this page, on a wide screen', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  for (const entry of PAGES) {
    test(`${entry.name}: a rail lists the sections in page order and stays in view`, async ({ page }) => {
      const headings = await open(page, entry);
      const nav = contents(page).getByRole('navigation', { name: 'On this page' });
      await expect(nav.getByRole('link')).toHaveText(headings);
      // Beside the page, not above it, and still on screen at the foot of the page.
      const rail = (await contents(page).boundingBox())!;
      const title = (await page.locator('h1').first().boundingBox())!;
      expect(rail.x + rail.width).toBeLessThanOrEqual(title.x);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect(contents(page)).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    });
  }

  test('a section picked from the rail comes to the top, clear of the nav row, and is in the address', async ({ page }) => {
    await open(page, PAGES[0]);
    await contents(page).getByRole('link', { name: 'Timeline', exact: true }).click();
    const section = page.locator('section[aria-labelledby="plan-timeline"]');
    await expect(section).toBeFocused();
    await expect(page).toHaveURL(/\/project-plan#section-timeline$/);
    // Where the section comes to rest: under the nav row, and close under it. Both are read
    // afresh on each look, and the look waits for the page to settle, for two reasons seen in
    // traces of this jump on Dec. 31, 2026. The nav row only reaches the top once the site header
    // above it has scrolled away, so read once just after the click it is some 45 px too low.
    // And when the page is still growing at the click, the section is put back without a smooth
    // scroll, which for about a sixth of a second leaves it up to 240 px above the nav row.
    const clearance = async (): Promise<number> => {
      const navRow = (await page.locator('.app-nav').boundingBox())!;
      return (await section.boundingBox())!.y - (navRow.y + navRow.height);
    };
    await expect
      .poll(async () => {
        const gap = await clearance();
        return gap >= 0 && gap < 40;
      })
      .toBe(true);
  });

  test('a page that grows while the jump is under way does not carry the section past its place', async ({ page }) => {
    await open(page, PAGES[0]);
    // Watched from inside the page, frame by frame: the highest the section ever gets. And the
    // page is made 400 px taller above the section at the first move of the scroll, as a chart
    // or map filling in would.
    await page.evaluate(() => {
      const section = document.querySelector('section[aria-labelledby="plan-timeline"]')!;
      const watch = window as unknown as { highest: number };
      watch.highest = Infinity;
      const look = (): void => {
        watch.highest = Math.min(watch.highest, section.getBoundingClientRect().top);
        requestAnimationFrame(look);
      };
      look();
      addEventListener('scroll', () => (document.querySelector<HTMLElement>('h1')!.style.paddingBottom = '400px'), { once: true });
    });
    await contents(page).getByRole('link', { name: 'Timeline', exact: true }).click();
    const section = page.locator('section[aria-labelledby="plan-timeline"]');
    // Where it rests: its scroll margin below the top of the window.
    const rest = await section.evaluate((element) => parseFloat(getComputedStyle(element).scrollMarginTop));
    await expect.poll(async () => Math.abs((await section.boundingBox())!.y - rest)).toBeLessThanOrEqual(2);
    await expect(page.locator('h1').first()).toHaveCSS('padding-bottom', '400px');
    // It came down to its place and never went above it on the way.
    expect(await page.evaluate(() => (window as unknown as { highest: number }).highest)).toBeGreaterThanOrEqual(rest - 2);
  });
});

test.describe('On this page, at 375 px wide', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  for (const entry of PAGES) {
    test(`${entry.name}: one row says how many sections, and opens to them`, async ({ page }) => {
      const headings = await open(page, entry);
      const row = contents(page).locator('summary');
      await expect(row).toHaveText(new RegExp(`^\\s*On this page\\s*${entry.sections} sections\\s*$`));
      expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(TOUCH_TARGET_PX);
      // Closed, the list is out of the way and out of the tab order.
      await expect(contents(page).getByRole('link')).toHaveCount(0);
      await row.focus();
      await page.keyboard.press('Enter');
      const links = contents(page).getByRole('link');
      await expect(links).toHaveText(headings);
      for (const box of await links.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().height))) {
        expect(box).toBeGreaterThanOrEqual(TOUCH_TARGET_PX);
      }
      // The open list fits the screen.
      const panel = (await contents(page).locator('.contents__panel').boundingBox())!;
      expect(panel.x + panel.width).toBeLessThanOrEqual(375);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    });
  }

  test('the row stays under the nav row, and a section picked from it closes the list and lands below it', async ({ page }) => {
    await open(page, PAGES[0]);
    await page.evaluate(() => window.scrollTo(0, 6000));
    const row = contents(page).locator('summary');
    await expect(row).toBeInViewport();
    const navRow = (await page.locator('.app-nav').boundingBox())!;
    // Tucked against the nav row: no strip of the page shows between the two.
    expect((await contents(page).boundingBox())!.y).toBeLessThanOrEqual(navRow.y + navRow.height);
    await row.click();
    await contents(page).getByRole('link', { name: 'Action Items', exact: true }).click();
    await expect(contents(page).locator('details')).not.toHaveAttribute('open', '');
    const heading = page.locator('#plan-actions');
    await expect(page).toHaveURL(/#section-action-items$/);
    await expect(heading).toBeInViewport();
    // The heading is not under the row.
    await expect
      .poll(async () => (await heading.boundingBox())!.y - ((await row.boundingBox())!.y + (await row.boundingBox())!.height))
      .toBeGreaterThanOrEqual(0);
  });
});
