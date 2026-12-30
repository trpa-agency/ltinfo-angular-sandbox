// The pages the Draft Master List of Dec. 11, 2026 combines, combined on Dec. 30, 2026: one
// page takes in the charts, maps, text, partners, and photos of the pages the list folds into
// it, and their old addresses go to it. A page with more than one map shows one at a time
// behind a chooser (the moreMaps setting), and its text names each part it took in. Also the
// four list programs with no data yet, which get a page that says so, and the featured pages,
// which are the list's Yes and Maybe. What the pages are made of is checked against the API;
// the maps and charts read live services, so a panel only has to leave its loading state.
import type { APIRequestContext, Locator, Page } from '@playwright/test';

import { API_URL, PANEL_TIMEOUT_MS, expect, seed, test } from './support';

interface Listed {
  MonitoringProgramID: number;
  MonitoringProgramName: string;
  CategoryName: string;
  Template: string;
  IsFeatured: boolean;
}

interface Detail extends Listed {
  MonitoringProgramDescription: string | null;
  DashboardConfig: {
    measures?: { title: string; heading?: string }[];
    mapLayer?: { title?: string };
    sitesLayer?: object;
    moreMaps?: { title?: string; mapLayer?: { title?: string }; sitesLayer?: object }[];
  } | null;
}

const programs = async (request: APIRequestContext): Promise<Listed[]> =>
  (await (await request.get(`${API_URL}/monitoring-programs`)).json()) as Listed[];
const detail = async (request: APIRequestContext, id: number): Promise<Detail> =>
  (await (await request.get(`${API_URL}/monitoring-programs/${id}`)).json()) as Detail;

const chooser = (page: Page): Locator => page.locator('esa-button-toggle.map-choice');
const sitesPanel = (page: Page): Locator => page.locator('app-sites-panel');
const headings = (page: Page): Locator => page.locator('.measures__heading');

test.describe('Combined pages in the API', () => {
  test('every page that was taken in is gone, and the page that took it in is there', async ({ request }) => {
    const ids = new Set((await programs(request)).map((program) => program.MonitoringProgramID));
    for (const [kept, gone] of Object.entries(seed.combined)) {
      expect(ids.has(Number(kept)), `page ${kept}`).toBe(true);
      for (const id of gone) {
        expect(ids.has(id), `page ${id}`).toBe(false);
        expect((await request.get(`${API_URL}/monitoring-programs/${id}`)).status(), `page ${id}`).toBe(404);
      }
    }
  });

  test('a combined page keeps each map it took in whole, as a second map', async ({ request }) => {
    // The pages whose parts had a map of their own.
    for (const id of [78, 9797, 63, 9790, 54, 4, 68]) {
      const config = (await detail(request, id)).DashboardConfig!;
      expect(config.mapLayer ?? config.sitesLayer, `page ${id}, its own map`).toBeTruthy();
      expect(config.moreMaps, `page ${id}, its second map`).toHaveLength(1);
      expect(config.moreMaps![0].mapLayer ?? config.moreMaps![0].sitesLayer, `page ${id}`).toBeTruthy();
    }
    // The pages whose parts had charts only.
    for (const id of [43, 69, 36, 66]) expect((await detail(request, id)).DashboardConfig!.moreMaps, `page ${id}`).toBeUndefined();
  });

  test('Uncommon and Sensitive Plants holds its charts under three headings, and its text in named parts', async ({ request }) => {
    const { id, name, category, charts, maps, firstParts } = seed.sensitivePlants;
    const program = await detail(request, id);
    expect(program).toMatchObject({ MonitoringProgramName: name, CategoryName: category, IsFeatured: false });
    const measures = program.DashboardConfig!.measures!;
    expect(measures).toHaveLength(charts);
    expect(measures.filter((measure) => measure.heading).map((measure) => measure.heading)).toEqual([...seed.sensitivePlants.headings]);
    expect([program.DashboardConfig!.mapLayer!.title, program.DashboardConfig!.moreMaps![0].title]).toEqual([...maps]);
    // A part is named by a line of its own that starts with two number signs.
    const parts = (program.MonitoringProgramDescription ?? '').split('\n\n').filter((line) => line.startsWith('## '));
    expect(parts.slice(0, firstParts.length)).toEqual(firstParts.map((part) => `## ${part}`));
    // The intro comes first, before the first named part.
    expect(program.MonitoringProgramDescription!.startsWith('## ')).toBe(false);
  });

  test('Demographics is LT Info program 68, with the three pages that made it up', async ({ request }) => {
    const { id, name, category, charts, maps } = seed.demographics;
    const program = await detail(request, id);
    expect(program).toMatchObject({ MonitoringProgramName: name, CategoryName: category, Template: 'charts', IsFeatured: true });
    const measures = program.DashboardConfig!.measures!;
    expect(measures).toHaveLength(charts);
    expect(measures.filter((measure) => measure.heading).map((measure) => measure.heading)).toEqual([...seed.demographics.headings]);
    expect(1 + program.DashboardConfig!.moreMaps!.length).toBe(maps);
  });

  test('the list programs with no data yet have a content page with no chart or map settings', async ({ request }) => {
    for (const { id, name, category, featured } of seed.placeholders) {
      const program = await detail(request, id);
      expect(program, name).toMatchObject({ MonitoringProgramName: name, CategoryName: category, Template: 'context', IsFeatured: featured });
      expect(program.DashboardConfig, name).toBeNull();
      // The page says plainly that nothing is loaded.
      expect(program.MonitoringProgramDescription, name).toMatch(/No data is loaded here|no results to show yet/);
    }
  });
});

test.describe('Combined pages', () => {
  test('an old address goes to the page that took it in', async ({ page }) => {
    // One address from each combined page.
    for (const [kept, gone] of Object.entries(seed.combined)) {
      await page.goto(`/programs/${gone[0]}`);
      await expect(page, `page ${gone[0]}`).toHaveURL(new RegExp(`/programs/${kept}$`));
    }
  });

  test('a page with two maps shows one at a time, and the chooser names both', async ({ page }) => {
    test.setTimeout(PANEL_TIMEOUT_MS * 3);
    const { id, name, maps } = seed.sensitivePlants;
    await page.goto(`/programs/${id}`);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(chooser(page)).toHaveCount(1);
    await expect(chooser(page).getByRole('radio')).toHaveText([...maps]);
    await expect(chooser(page).getByRole('radio', { name: maps[0] })).toBeChecked();
    await expect(sitesPanel(page)).toHaveCount(1);
    await expect(sitesPanel(page)).toContainText(maps[0]);

    await chooser(page).getByRole('radio', { name: maps[1] }).click();
    await expect(chooser(page).getByRole('radio', { name: maps[1] })).toBeChecked();
    await expect(sitesPanel(page)).toHaveCount(1);
    await expect(sitesPanel(page)).toContainText(maps[1]);
    await expect(sitesPanel(page)).toHaveAttribute('data-state', /^(ready|empty|error)$/, { timeout: PANEL_TIMEOUT_MS });
  });

  test('a page with one map has no chooser', async ({ page }) => {
    await page.goto(`/programs/${seed.transit.id}`);
    await expect(page.getByRole('heading', { level: 1, name: seed.transit.name })).toBeVisible();
    await expect(sitesPanel(page)).toHaveCount(1);
    await expect(chooser(page)).toHaveCount(0);
  });

  test('the charts sit under the headings of the parts, and the text names each part', async ({ page }) => {
    const { id, name, firstParts } = seed.sensitivePlants;
    await page.goto(`/programs/${id}`);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(headings(page)).toHaveText([...seed.sensitivePlants.headings]);
    const parts = page.locator('app-program-story .prose__part');
    await expect(parts.first()).toHaveText(firstParts[0]);
    await expect(parts.nth(1)).toHaveText(firstParts[1]);
    // The label line is a heading on the page, never shown with its number signs.
    await expect(page.locator('app-program-story')).not.toContainText('##');
  });

  test('a page of many parts shows their names closed, each holding its description and approach', async ({ page }) => {
    const { id, name, parts, firstParts } = seed.sensitivePlants;
    await page.goto(`/programs/${id}`);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    const part = page.locator('app-program-story details.part');
    // One disclosure a part: a name is on the page once, not once for each of its two texts.
    await expect(part).toHaveCount(parts);
    await expect(page.locator('app-program-story details.part[open]')).toHaveCount(0);
    const first = part.filter({ has: page.getByRole('heading', { name: firstParts[0], exact: true }) });
    await first.locator('summary').click();
    await expect(first).toHaveAttribute('open', '');
    await expect(first.getByRole('heading', { name: 'Monitoring approach' })).toBeVisible();
    // The summary is tall enough to hit with a finger.
    expect((await first.locator('summary').boundingBox())!.height).toBeGreaterThanOrEqual(44);
    // One control opens every part, for a reader who wants the whole text.
    await page.getByRole('button', { name: `Open all ${parts} parts` }).click();
    await expect(page.locator('app-program-story details.part[open]')).toHaveCount(parts);
    await page.getByRole('button', { name: 'Close all parts' }).click();
    await expect(page.locator('app-program-story details.part[open]')).toHaveCount(0);
  });

  test('a page of a few parts shows them open, under the names its chart groups use', async ({ page }) => {
    const { id, name, parts } = seed.demographics;
    await page.goto(`/programs/${id}`);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(page.locator('app-program-story .prose__part')).toHaveText([...parts]);
    await expect(page.locator('app-program-story details.part[open]')).toHaveCount(parts.length);
    await expect(page.getByRole('button', { name: /^Open all/ })).toHaveCount(0);
  });

  test('the site count names the map it counts, on a page of two maps', async ({ page }) => {
    test.setTimeout(PANEL_TIMEOUT_MS * 3);
    const { id, name, siteCountNote } = seed.sensitivePlants;
    await page.goto(`/programs/${id}`);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(sitesPanel(page)).toHaveAttribute('data-state', /^(ready|empty|error)$/, { timeout: PANEL_TIMEOUT_MS });
    test.skip((await sitesPanel(page).getAttribute('data-state')) !== 'ready', 'The map service did not answer.');
    await expect(page.locator('app-summary-tiles [data-tile="total"]')).toContainText(siteCountNote);
  });

  test.describe('at 375 px wide', () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test('the map chooser is a select the width of the page, with every map in it', async ({ page }) => {
      test.setTimeout(PANEL_TIMEOUT_MS * 3);
      const { id, name, maps } = seed.sensitivePlants;
      await page.goto(`/programs/${id}`);
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
      await expect(chooser(page)).toHaveCount(0);
      const select = page.locator('esa-select.map-choice');
      await expect(select).toHaveCount(1);
      // No name is cut off: the control fits the screen and is tall enough to hit.
      const box = (await select.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(375);
      // The Ecology select is a combobox that opens a list of options.
      await select.getByRole('combobox').click();
      await expect(select.getByRole('option')).toHaveText([...maps]);
      await select.getByRole('option', { name: maps[1] }).click();
      await expect(sitesPanel(page)).toContainText(maps[1]);
    });
  });

  test('one chooser picks the plant for the two population charts', async ({ page }) => {
    test.setTimeout(PANEL_TIMEOUT_MS * 3);
    const { id, name, plants } = seed.sensitivePlants;
    await page.goto(`/programs/${id}`);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    const sites = page.locator('app-chart-panel').filter({ hasText: 'Subpopulation sites by population' });
    await expect(sites).toHaveAttribute('data-state', /^(ready|empty|error)$/, { timeout: PANEL_TIMEOUT_MS });
    test.skip((await sites.getAttribute('data-state')) !== 'ready', 'The map service did not answer.');
    // The service files each plant under a code; the chooser names the plants, one shown at a time.
    const pick = sites.locator('esa-select.panel__pick');
    await expect(pick).toHaveCount(1);
    const choices = await pick.evaluate((select) =>
      (select as unknown as { options: (string | { label: string })[] }).options.map((option) =>
        typeof option === 'string' ? option : option.label,
      ),
    );
    expect([...choices].sort()).toEqual([...plants].sort());
    await expect(sites).not.toContainText('DRASA2');
  });

  test('a placeholder page says that no data is loaded and shows no charts or map', async ({ page }) => {
    for (const { id, name } of seed.placeholders) {
      await page.goto(`/programs/${id}`);
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
      await expect(page.locator('.program')).toHaveAttribute('data-template', 'context');
      await expect(page.locator('app-chart-panel')).toHaveCount(0);
      await expect(sitesPanel(page)).toHaveCount(0);
    }
  });

  test('the featured placeholder points to where its numbers are today', async ({ page, request }) => {
    const { id, text, href } = seed.forestTreatmentsLink;
    const program = (await (await request.get(`${API_URL}/monitoring-programs/${id}`)).json()) as { RelatedLinks: { Url: string }[] };
    expect(program.RelatedLinks.map((link) => link.Url)).toEqual([href]);
    await page.goto(`/programs/${id}`);
    await expect(page.locator('app-header-links').getByRole('link', { name: text })).toHaveAttribute('href', href);
  });
});

test.describe('Featured pages', () => {
  test('are the programs the Draft Master List marks Yes or Maybe, and no others', async ({ request }) => {
    const featured = (await programs(request)).filter((program) => program.IsFeatured).map((program) => program.MonitoringProgramID);
    expect([...featured].sort((a, b) => a - b)).toEqual([...seed.featuredIds]);
    // Regional Stormwater was featured until Dec. 30, 2026; the list says No.
    expect(featured).not.toContain(16);
    // Uncommon and Sensitive Plants is a combined page and the list says No.
    expect(featured).not.toContain(seed.sensitivePlants.id);
  });
});
