// Two pages set up in extra-categories.json, one for each way partner or unpublished data
// reaches the dashboard: Affordable and Workforce Housing charts files extracted from a TRPA
// spreadsheet, and Traffic Volumes takes in the SMART cameras, partner data TRPA loads to its
// own service, as a second set of sites beside the state count stations.
// The housing charts must draw, since the app serves their files. The camera charts read
// maps.trpa.org live, so their panels only have to settle.
import type { Locator, Page } from '@playwright/test';

import { API_URL, PANEL_TIMEOUT_MS as PROFILE_TIMEOUT_MS, expect, seed, test } from './support';

const PANEL_TIMEOUT_MS = 60_000;

const chartPanels = (page: Page): Locator => page.locator('app-chart-panel');
const panelTitles = (page: Page): Locator => chartPanels(page).locator('.esa-card__title');

async function openProgram(page: Page, id: number, name: string): Promise<void> {
  await page.goto(`/programs/${id}`);
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

test.describe('Affordable and Workforce Housing', () => {
  const { id, name, charts, category } = seed.affordableHousing;

  test('charts the housing inventory from its three extracted files', async ({ page }) => {
    await openProgram(page, id, name);
    await expect(page.locator('.program')).toHaveAttribute('data-template', 'charts');
    await expect(chartPanels(page)).toHaveCount(charts.length);
    await expect(panelTitles(page)).toHaveText([...charts]);
    for (const panel of await chartPanels(page).all()) {
      await expect(panel).toHaveAttribute('data-state', 'ready', { timeout: PANEL_TIMEOUT_MS });
      // Every chart credits the page the inventory was read from.
      await expect(panel.locator('.panel__source a')).toHaveText('TRPA Housing Progress page');
    }
    // No map: the inventory has parcel numbers and no coordinates.
    await expect(page.locator('app-sites-panel')).toHaveCount(0);
  });

  test('the table behind the first chart totals the inventory by jurisdiction and status', async ({ page, request }) => {
    const file = (await (await request.get('/data/housing/units-by-jurisdiction.json')).json()) as {
      rows: { Jurisdiction: string; Status: string; Units: number }[];
    };
    expect(file.rows.length).toBeGreaterThan(10);
    expect(new Set(file.rows.map((row) => row.Status))).toEqual(
      new Set(['Built before 2012', 'Built 2012 or later', 'Permitted, not built', 'Bonus units reserved']),
    );

    await openProgram(page, id, name);
    const first = chartPanels(page).first();
    await expect(first).toHaveAttribute('data-state', 'ready', { timeout: PANEL_TIMEOUT_MS });
    await first.getByRole('radio', { name: 'Table' }).click();
    await expect(first.locator('.panel__grid tbody tr')).toHaveCount(file.rows.length);
    await expect(first.locator('.panel__grid thead th')).toHaveText(['Jurisdiction', 'Status', 'Units']);
  });

  test('is listed under Demographics and Socioeconomics, and its files are extracted-file sources', async ({ page, request }) => {
    const programs = (await (await request.get(`${API_URL}/monitoring-programs`)).json()) as {
      MonitoringProgramID: number;
      CategoryName: string;
      Template: string;
    }[];
    expect(programs.find((program) => program.MonitoringProgramID === id)).toMatchObject({ CategoryName: category, Template: 'charts' });

    // The Data Model page is LT Info's, so a sandbox-only program shows by name, not as a link.
    await page.goto('/data-model');
    await page.getByLabel('Find a program, chart, layer, or field').fill('units-built-by-year.json');
    const source = page.locator('.dm-source');
    await expect(source).toHaveCount(1);
    await source.locator('summary').click();
    await expect(source.locator('.dm-layer__head')).toContainText('Extracted File');
    await expect(source.locator('.dm-use__program').first()).toContainText(name);
  });
});

test.describe('Traffic Volumes with the SMART cameras', () => {
  const { id, name, charts, stationCharts, headings, stations, cameras, category, service } = seed.trafficVolumes;
  /** The count stations' chart, the six camera charts, and the sites-monitored-each-year chart. */
  const measureTitles = [...stationCharts, ...charts];
  const cameraPanels = (page: Page): Locator => chartPanels(page).filter({ hasText: 'Camera' });

  test('leads with one map of both networks, then the charts of each under its own heading', async ({ page }) => {
    test.setTimeout(PANEL_TIMEOUT_MS * 3);
    await openProgram(page, id, name);
    await expect(page.locator('.program')).toHaveAttribute('data-template', 'map');
    await expect(page.locator('app-sites-panel')).toHaveCount(1);
    await expect(page.locator('.measures__heading')).toHaveText([...headings]);
    await expect(chartPanels(page)).toHaveCount(measureTitles.length + 1);
    await expect(page.locator('app-measurements-block .esa-card__title')).toHaveText(measureTitles);
    for (const panel of [...(await chartPanels(page).all()), page.locator('app-sites-panel')]) {
      await expect(panel).toHaveAttribute('data-state', /^(ready|empty|error)$/, { timeout: PANEL_TIMEOUT_MS });
    }
    // Every camera chart reads the camera service, and says so.
    await expect(cameraPanels(page)).toHaveCount(charts.length);
    for (const link of await cameraPanels(page).locator('.panel__source a').all()) {
      await expect(link).toHaveAttribute('href', new RegExp(`^${service}/\\d+$`));
    }
  });

  test('the map lists the count stations and the cameras as two groups, each with its source', async ({ page }) => {
    test.setTimeout(PROFILE_TIMEOUT_MS * 3);
    await openProgram(page, id, name);
    const panel = page.locator('app-sites-panel');
    await expect(panel).toHaveAttribute('data-state', /^(ready|empty|error)$/, { timeout: PROFILE_TIMEOUT_MS });
    test.skip((await panel.getAttribute('data-state')) !== 'ready', 'The map service did not answer.');
    await expect(panel).toContainText('Count station');
    await expect(panel).toContainText('SMART camera');
    await expect(panel.locator('.sites-panel__source a')).toHaveCount(2);
    await expect(panel.locator('.sites-panel__source a').last()).toHaveAttribute('href', `${service}/0`);
  });

  test('the API seeds stations and cameras as its mapped sites, and its settings hold the cameras as a second set', async ({ request }) => {
    const programs = (await (await request.get(`${API_URL}/monitoring-programs`)).json()) as {
      MonitoringProgramID: number;
      CategoryName: string;
      SiteCount: number;
      PartnerNames: string[];
    }[];
    const listed = programs.find((program) => program.MonitoringProgramID === id)!;
    expect(listed).toMatchObject({ CategoryName: category, SiteCount: stations + cameras });
    expect(listed.PartnerNames).toContain('Tahoe Transportation District');
    // The cameras' own page is gone.
    expect(programs.find((program) => program.MonitoringProgramID === 9931)).toBeUndefined();

    const detail = (await (await request.get(`${API_URL}/monitoring-programs/${id}`)).json()) as {
      DashboardConfig: {
        sitesLayer: { layer: number; group: string };
        moreSites: { service: string; layer: number; group: string }[];
        measures: { title: string; heading?: string; service?: string; pick?: string }[];
      };
    };
    expect(detail.DashboardConfig.sitesLayer).toMatchObject({ layer: 10, group: 'Count station' });
    expect(detail.DashboardConfig.moreSites).toHaveLength(1);
    expect(detail.DashboardConfig.moreSites[0]).toMatchObject({ service, layer: 0, group: 'SMART camera' });
    expect(detail.DashboardConfig.measures.map((measure) => measure.title)).toEqual(measureTitles);
    expect(detail.DashboardConfig.measures.filter((measure) => measure.heading).map((measure) => measure.heading)).toEqual([...headings]);
    for (const measure of detail.DashboardConfig.measures.slice(stationCharts.length)) {
      expect(measure).toMatchObject({ service, pick: 'LocationName' });
    }
  });

  test('the old camera page address lands on Traffic Volumes', async ({ page }) => {
    await page.goto('/programs/9931');
    await expect(page).toHaveURL(new RegExp(`/programs/${id}$`));
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  });

  test('a camera opens with the aerial view attached to it in the map service', async ({ page, request }) => {
    test.setTimeout(PROFILE_TIMEOUT_MS * 3);
    const detail = (await (await request.get(`${API_URL}/monitoring-programs/${id}`)).json()) as {
      DashboardConfig: { moreSites: { profile: { photos: { join: { from: string; to: string }; layout: string } } }[] };
    };
    expect(detail.DashboardConfig.moreSites[0].profile.photos).toMatchObject({ join: { from: 'name', to: 'LocationName' }, layout: 'panorama' });

    await openProgram(page, id, name);
    const panel = page.locator('app-sites-panel');
    await expect(panel).toHaveAttribute('data-state', /^(ready|empty|error)$/, { timeout: PROFILE_TIMEOUT_MS });
    // The cameras come from maps.trpa.org; when it does not answer there is no camera to open.
    test.skip((await panel.getAttribute('data-state')) !== 'ready', 'The camera service did not answer.');

    await page.locator('.site-list__row:not([disabled])').filter({ hasText: 'Hwy 50 at Hwy 89' }).first().click();
    const profile = page.locator('app-site-profile');
    await expect(profile.locator('.profile__name')).toHaveText('Hwy 50 at Hwy 89');
    // A camera is called a camera, and its profile comes from its own layer.
    await expect(profile).toContainText('SMART camera');
    await expect(profile.locator('.profile__section-title')).toHaveText('Aerial view of the intersection', { timeout: PROFILE_TIMEOUT_MS });
    await expect(profile.locator('.profile__photo--wide img')).toHaveAttribute(
      'src',
      // A copy the map service scales down for the card.
      new RegExp(`^${service}/0/\\d+/attachments/\\d+\\?w=1200$`),
    );
  });

  test('the walking and biking chart marks the months with no counts as No Data', async ({ page }) => {
    test.setTimeout(PANEL_TIMEOUT_MS * 3);
    await openProgram(page, id, name);
    const walking = chartPanels(page).filter({ hasText: 'People walking and biking each day' });
    await expect(walking).toHaveAttribute('data-state', /^(ready|empty|error)$/, { timeout: PANEL_TIMEOUT_MS });
    test.skip((await walking.getAttribute('data-state')) !== 'ready', 'The camera service did not answer.');
    // The camera shown first is the one with the most rows, Hwy 50 at Hwy 89, and its record
    // runs unbroken (no more than three days missing in a row), so nothing is marked. Until
    // Dec. 30, 2026 this test found holes there, which were the chart's own: it had read the
    // first 2,000 groups of every camera's record as the whole of it (e2e/map-service.spec.ts).
    await expect(walking).toHaveAttribute('data-gaps', '0');
    await expect(walking.locator('.visually-hidden').first()).not.toContainText('No data between');

    // The Kings Beach camera was dark from Feb. 26 to July 17, 2026, and for six weeks in the
    // summer of 2025. Choosing it asks the service for that camera alone.
    const pick = walking.locator('esa-select.panel__pick');
    await pick.getByRole('combobox').click();
    await pick.getByRole('option', { name: /Kings Beach/ }).click();
    await expect(walking).toHaveAttribute('data-gaps', /^[1-9]\d*$/, { timeout: PANEL_TIMEOUT_MS });
    await expect(walking.locator('.visually-hidden').first()).toContainText('No data between');
  });

  test('the Data Model page lists the camera service as partner data in a TRPA pipeline', async ({ page }) => {
    await page.goto('/data-model');
    const card = page.locator('.dm-path', { has: page.locator('.dm-path__name', { hasText: /^Partner Data, TRPA Pipeline$/ }) });
    // The camera layer and its five tables, and the camera sites plus the six charts on them.
    await expect(card.locator('.dm-path__facts')).toContainText('6 layers, 7 uses');
    await expect(card.locator('.dm-path__facts dt', { hasText: 'Transportation_SMART' })).toHaveCount(1);
    await expect(card.locator('.dm-path__facts')).toContainText('Tahoe Transportation District');
    await expect(card.getByRole('link', { name: 'SMART_Phase1' })).toHaveAttribute(
      'href',
      'https://github.com/trpa-agency/Transportation/tree/main/SMART_Phase1',
    );

    await page.getByLabel('Find a program, chart, layer, or field').fill('Transportation_SMART');
    const source = page.locator('.dm-source');
    await expect(source).toHaveCount(1);
    await source.locator('summary').click();
    await expect(source.locator('.dm-layer')).toHaveCount(6);
    for (const head of await source.locator('.dm-layer__head').all()) {
      await expect(head).toContainText('Partner Data, TRPA Pipeline');
    }
    // The Data Model page reads the LT Info snapshot in public/data/ltinfo, taken before the
    // cameras were folded into Traffic Volumes, so it still names their own page. Change this to
    // `name` when the snapshot is refreshed.
    await expect(source.locator('.dm-use__program').first()).toContainText('SMART Traffic Cameras');
  });
});
