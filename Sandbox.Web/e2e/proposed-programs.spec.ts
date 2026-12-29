// The Proposed Programs page: the Draft Master List against the sandbox's pages, then the page
// itself. The list is public/data/master-list/program-dispositions.json, fetched from the site
// (the test image carries no public/ folder), and the pages are the API's programs. The rules
// are lib/proposed-programs.ts.
import type { APIRequestContext } from '@playwright/test';
import { expect as nodeExpect, test as nodeTest } from '@playwright/test';

import {
  DISPOSITIONS_FILE,
  Dispositions,
  byCategory,
  checkPlacements,
  leavingLabel,
  listTally,
  placementCounts,
  plainName,
  sandboxState,
  unlistedGroups,
} from '../src/app/lib/proposed-programs';
import { API_URL, BASE_URL, expect, seed, test } from './support';

interface SandboxProgram {
  MonitoringProgramID: number;
  CategoryName: string;
}

async function loadList(request: APIRequestContext): Promise<Dispositions> {
  const response = await request.get(`${BASE_URL}/${DISPOSITIONS_FILE}`);
  expect(response.status(), DISPOSITIONS_FILE).toBe(200);
  return (await response.json()) as Dispositions;
}

async function loadPrograms(request: APIRequestContext): Promise<SandboxProgram[]> {
  return (await (await request.get(`${API_URL}/monitoring-programs`)).json()) as SandboxProgram[];
}

/** What the list holds today. Change a number here when the list changes. */
const LIST = {
  programs: 48,
  categories: 12,
  onDashboard: { yes: 23, maybe: 25 },
  featured: { yes: 17, maybe: 17, no: 14 },
  kind: { new: 10, existing: 38 },
  pages: { page: 42, absorbed: 36, leaving: 6, notOnList: 30 },
  ltinfoOnly: 5,
  unlistedGroups: 6,
};

nodeTest.describe('Proposed program names', () => {
  nodeTest('are read in house style: "and", never an ampersand', () => {
    nodeExpect(plainName('Uncommon & Sensitive Plants')).toBe('Uncommon and Sensitive Plants');
    nodeExpect(plainName('Watercraft inspection & decontamination')).toBe('Watercraft inspection and decontamination');
    nodeExpect(plainName('Noise - Highways')).toBe('Noise - Highways');
  });
});

test.describe('Draft Master List', () => {
  test('has the programs, categories, and answers the page counts', async ({ request }) => {
    const list = await loadList(request);
    const tally = listTally(list.programs);
    expect(tally.programs).toBe(LIST.programs);
    expect(tally.categories).toBe(LIST.categories);
    expect(tally.onDashboard).toEqual(LIST.onDashboard);
    expect(tally.featured).toEqual(LIST.featured);
    expect(tally.kind).toEqual(LIST.kind);
    expect(tally.withPage).toBe(LIST.pages.page);
    expect(new Set(list.programs.map((program) => program.key)).size).toBe(LIST.programs);
  });

  test('places every sandbox page exactly once', async ({ request }) => {
    const [list, programs] = [await loadList(request), await loadPrograms(request)];
    expect(programs).toHaveLength(seed.programs);
    const check = checkPlacements(
      list,
      programs.map((program) => program.MonitoringProgramID),
    );
    expect(check).toEqual({ missing: [], twice: [], unknown: [] });
    expect(placementCounts(list)).toEqual(LIST.pages);
  });

  test('the sandbox files every page with a list row under the list category', async ({ request }) => {
    const [list, programs] = [await loadList(request), await loadPrograms(request)];
    const category = new Map(programs.map((program) => [program.MonitoringProgramID, program.CategoryName]));
    for (const program of list.programs) {
      for (const id of [program.page, ...program.absorbs]) {
        if (id !== null) expect(category.get(id), `${program.key}, page ${id}`).toBe(plainName(program.category));
      }
    }
  });

  test('says what the sandbox has for a program, and what happens to a page that leaves', async ({ request }) => {
    const list = await loadList(request);
    const state = (key: string) => sandboxState(list.programs.find((program) => program.key === key)!);
    expect(state('tahoe-yellow-cress')).toBe('built');
    expect(state('uncommon-and-sensitive-plants')).toBe('to-fold');
    expect(state('criteria-pollutants')).toBe('to-combine');
    expect(state('eyes-on-the-lake')).toBe('none');

    expect(leavingLabel(list.leaving['1'])).toBe('Removed');
    expect(leavingLabel(list.leaving['59'])).toBe('Moves to the Threshold Dashboard');

    const groups = unlistedGroups(list.notOnList);
    expect(groups).toHaveLength(LIST.unlistedGroups);
    expect(groups.reduce((sum, group) => sum + group.ids.length, 0)).toBe(LIST.pages.notOnList);

    // Every LT Info program the list builds on is in the LT Info record the file keeps.
    for (const program of list.programs) {
      if (program.ltinfoId !== undefined) expect(list.ltinfoCategories[String(program.ltinfoId)], program.key).toBeTruthy();
    }
  });
});

test.describe('Proposed Programs page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/proposed-programs');
    await expect(page.getByRole('heading', { level: 1, name: 'Proposed Programs' })).toBeVisible();
    await expect(page.locator('.ptable__table--programs tbody').first()).toBeVisible();
  });

  test('opens with the status of the list and its four counts', async ({ page, request }) => {
    const list = await loadList(request);
    await expect(page).toHaveTitle(/^Proposed Programs \| Monitoring Dashboard/);
    await expect(page.locator('.pp__meta')).toContainText(list._status);
    const tiles = page.locator('.pp__tiles esa-stat');
    await expect(tiles).toHaveCount(4);
    await expect(tiles.nth(0)).toContainText(String(LIST.programs));
    await expect(tiles.nth(0)).toContainText(`In ${LIST.categories} categories`);
    await expect(tiles.nth(1)).toContainText(`${LIST.onDashboard.maybe} more are a maybe`);
    await expect(tiles.nth(2)).toContainText(`${LIST.featured.maybe} maybe, ${LIST.featured.no} not featured`);
    await expect(tiles.nth(3)).toContainText(`${LIST.pages.page} of ${LIST.programs}`);
    await expect(tiles.nth(3)).toContainText(`${LIST.pages.absorbed} more pages fold into them`);
  });

  test('lists every program under its category, each category linked to its page here', async ({ page, request }) => {
    const groups = byCategory((await loadList(request)).programs);
    const table = page.locator('.ptable__table--programs');
    await expect(table.locator('tbody')).toHaveCount(groups.length);
    await expect(table.locator('tbody tr:not(.ptable__group)')).toHaveCount(LIST.programs);
    for (const group of groups) {
      const body = table.locator(`tbody[data-category="${group.category}"]`);
      await expect(body.locator('tr:not(.ptable__group)'), group.category).toHaveCount(group.programs.length);
      await expect(body.locator('.ptable__group').getByRole('link', { name: group.category })).toHaveAttribute(
        'href',
        /\/category\/[a-z-]+$/,
      );
    }
  });

  test('shows the list answers, the page a program lives on, and the pages it folds in', async ({ page }) => {
    const row = (key: string) => page.locator(`tr[data-program="${key}"]`);

    const cress = row('tahoe-yellow-cress');
    await expect(cress).toHaveAttribute('data-state', 'built');
    await expect(cress.locator('esa-badge')).toHaveText(['Yes', 'Yes']);
    await expect(cress.getByRole('link', { name: seed.yellowCress.name })).toHaveAttribute('href', `/programs/${seed.yellowCress.id}`);

    const plants = row('uncommon-and-sensitive-plants');
    await expect(plants.getByRole('rowheader')).toContainText('Uncommon and Sensitive Plants');
    await expect(plants.locator('esa-badge')).toHaveText(['Maybe', 'No']);
    await expect(plants.locator('.pp-pages li')).toHaveCount(11);

    // No one page yet: the LT Info page it builds on, and the six pages that make it up.
    const pollutants = row('criteria-pollutants');
    await expect(pollutants).toHaveAttribute('data-state', 'to-combine');
    await expect(pollutants).toContainText('Builds on Air Quality (LT Info program 67)');
    await expect(pollutants.locator('.pp-pages').getByRole('link', { name: seed.ozone.name })).toHaveAttribute(
      'href',
      `/programs/${seed.ozone.id}`,
    );

    await expect(row('eyes-on-the-lake')).toContainText('No page yet');
    await expect(row('bicycle-and-pedestrian')).toContainText('To be renamed Active Transportation Volumes');
    await expect(row('fish-habitat-mapping')).toContainText('Ended');
  });

  test('lists the pages leaving the dashboard and the pages the list has no row for', async ({ page }) => {
    const leaving = page.locator('section[aria-labelledby="pp-leaving"]');
    await expect(leaving.locator('tbody tr')).toHaveCount(LIST.pages.leaving);
    await expect(leaving.locator('tr[data-page="59"]')).toContainText('Moves to the Threshold Dashboard');
    await expect(leaving.locator('tr[data-page="1"]')).toContainText('Removed');
    await expect(leaving.locator('.pp-plain li')).toHaveCount(LIST.ltinfoOnly);

    const unlisted = page.locator('section[aria-labelledby="pp-unlisted"]');
    await expect(unlisted.locator('.ptable__group')).toHaveCount(LIST.unlistedGroups);
    await expect(unlisted.locator('tbody tr:not(.ptable__group)')).toHaveCount(LIST.pages.notOnList);
    await expect(unlisted.getByRole('link', { name: seed.lakeConditions.name })).toHaveAttribute(
      'href',
      `/programs/${seed.lakeConditions.id}`,
    );

    await expect(page.locator('[data-check="pages"]')).toHaveText(
      `The sandbox has ${seed.programs} pages. ${LIST.pages.page} are a proposed program's page, ${LIST.pages.absorbed} fold into one, ${LIST.pages.leaving} leave the dashboard, and ${LIST.pages.notOnList} are not on the list.`,
    );
  });

  test('follows the writing rules: no ampersands, long dashes, or percent signs', async ({ page }) => {
    const text = await page.locator('.pp').innerText();
    expect(text).not.toMatch(/[&\u2013\u2014%]/);
  });

  test('goes back to the Redesign Plan from its breadcrumb', async ({ page }) => {
    await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Redesign Plan' }).click();
    await expect(page).toHaveURL(/\/project-plan$/);
  });
});

test.describe('Proposed Programs page at 375 px wide', () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test('does not scroll sideways; the tables scroll in their own boxes', async ({ page }) => {
    await page.goto('/proposed-programs');
    await expect(page.locator('.ptable__table--programs tbody').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(await page.locator('.ptable').first().evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  });
});
