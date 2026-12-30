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
  /** Every program has a page since Dec. 30, 2026, when the last 30 pages were folded in; four are placeholders. */
  pages: { page: 48, absorbed: 0, leaving: 6, notOnList: 30 },
  placeholders: 4,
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
    expect(tally.placeholders).toBe(LIST.placeholders);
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
    expect(state('uncommon-and-sensitive-plants')).toBe('built');
    expect(state('criteria-pollutants')).toBe('built');
    expect(state('demographics')).toBe('built');
    expect(state('eyes-on-the-lake')).toBe('placeholder');
    // The rules still tell the other states apart, for a list that changes again.
    const row = list.programs[0];
    expect(sandboxState({ ...row, page: 1, absorbs: [2] })).toBe('to-fold');
    expect(sandboxState({ ...row, page: null, absorbs: [2] })).toBe('to-combine');
    expect(sandboxState({ ...row, page: null, absorbs: [] })).toBe('none');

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
    // The sandbox features the maybes too, and the tile says so beside the list's own count.
    await expect(tiles.nth(2)).toContainText(`The sandbox features all ${seed.featured}, the yes and the maybe`);
    await expect(tiles.nth(3)).toContainText(`${LIST.pages.page} of ${LIST.programs}`);
    await expect(tiles.nth(3)).toContainText(`${LIST.placeholders} are placeholders with no data yet`);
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

  test('the build status filter narrows the table, says how many it left, and clears again', async ({ page, request }) => {
    const list = await loadList(request);
    const counts = new Map<string, number>();
    for (const program of list.programs) counts.set(program.buildStatus, (counts.get(program.buildStatus) ?? 0) + 1);
    const statuses = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const rows = page.locator('.ptable__table--programs tbody tr[data-program]');
    const shown = page.locator('.pp-filter__count');
    await expect(rows).toHaveCount(LIST.programs);
    await expect(shown).toHaveText(`Showing ${LIST.programs} of ${LIST.programs} programs`);

    // Every status on the list is a choice, with its count, the largest first.
    const select = page.locator('esa-select.pp-filter__status');
    await select.getByRole('combobox').click();
    await expect(select.getByRole('option')).toHaveText([
      `All build statuses (${LIST.programs})`,
      ...statuses.map(([status, n]) => `${status} (${n})`),
    ]);

    // The smallest group: its rows only, under the categories that have one.
    const [status, n] = statuses[statuses.length - 1];
    await select.getByRole('option', { name: `${status} (${n})` }).click();
    await expect(rows).toHaveCount(n);
    await expect(shown).toHaveText(`Showing ${n} of ${LIST.programs} programs`);
    await expect(rows.locator('td:nth-child(5)')).toHaveText(Array.from({ length: n }, () => status));
    const categories = new Set(list.programs.filter((program) => program.buildStatus === status).map((program) => program.category));
    await expect(page.locator('.ptable__table--programs tbody')).toHaveCount(categories.size);
    // The four counts at the top are the list's, not the table's.
    await expect(page.locator('.pp esa-stat .esa-stat__value').first()).toHaveText(String(LIST.programs));

    await select.getByRole('combobox').click();
    await select.getByRole('option', { name: `All build statuses (${LIST.programs})` }).click();
    await expect(rows).toHaveCount(LIST.programs);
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
    // One page since Dec. 30, 2026: the eleven pages it folded in are gone.
    await expect(plants).toHaveAttribute('data-state', 'built');
    await expect(plants.getByRole('link', { name: seed.sensitivePlants.name })).toHaveAttribute('href', `/programs/${seed.sensitivePlants.id}`);
    await expect(plants.locator('.pp-pages li')).toHaveCount(0);

    // One page since Dec. 30, 2026, when the six pollutant pages were combined: nothing left to fold.
    const pollutants = row('criteria-pollutants');
    await expect(pollutants).toHaveAttribute('data-state', 'built');
    await expect(pollutants.getByRole('link', { name: seed.pollutants.name })).toHaveAttribute('href', `/programs/${seed.pollutants.id}`);
    await expect(pollutants.locator('.pp-pages li')).toHaveCount(0);

    // LT Info's Socio-Economic page (68), renamed, with the three pages that made it up folded in.
    const demographics = row('demographics');
    await expect(demographics).toHaveAttribute('data-state', 'built');
    await expect(demographics.getByRole('link', { name: seed.demographics.name })).toHaveAttribute('href', `/programs/${seed.demographics.id}`);
    await expect(demographics.locator('.pp-pages li')).toHaveCount(0);

    // A page that says what it will show and charts nothing is called a placeholder, not built.
    const eyes = row('eyes-on-the-lake');
    await expect(eyes).toHaveAttribute('data-state', 'placeholder');
    await expect(eyes).toContainText('Placeholder page, no data yet');
    await expect(eyes.getByRole('link', { name: seed.placeholders[1].name })).toHaveAttribute('href', `/programs/${seed.placeholders[1].id}`);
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
      `The sandbox has ${seed.programs} pages. ${LIST.pages.page} are a proposed program's page, none fold into one, ${LIST.pages.leaving} leave the dashboard, and ${LIST.pages.notOnList} are not on the list.`,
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

  test('the build status filter fits the screen and is tall enough to hit', async ({ page }) => {
    await page.goto('/proposed-programs');
    const box = (await page.locator('esa-select.pp-filter__status').getByRole('combobox').boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    expect(box.height).toBeGreaterThanOrEqual(44);
  });
});
