// Shared by both spec files: the two targets, the seed facts the tests count
// on, and a page fixture that fails any browser test that logs a console error.
import { test as base, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

const trimSlash = (url: string): string => url.replace(/\/+$/, '');

/** The web app. Page tests use relative paths, which Playwright joins to this. */
export const BASE_URL = trimSlash(process.env.BASE_URL ?? 'http://sandbox.web:4200');

/** The API, called directly, not through the /api proxy of the web app. */
export const API_URL = trimSlash(process.env.API_URL ?? 'http://sandbox.api:8080');

/** The three page layouts, as the API stores them. The page calls "context" the Content layout. */
export const TEMPLATES = ['map', 'charts', 'context'] as const;
export type Template = (typeof TEMPLATES)[number];

/** What a reader sees for each stored layout value. */
export const TEMPLATE_LABELS: Record<Template, string> = {
  map: 'Map',
  charts: 'Charts',
  context: 'Content',
};

/** What Sandbox.Database seeds. Change a number here when the seed changes. */
export const seed = {
  database: 'LTInfoSandbox',
  programs: 114,
  /** The Draft Master List's 12 categories, plus Recreation, Scenic Resources, and Climate and Lake Conditions. */
  categories: 15,
  featured: 16,
  /** The 16 programs seed.sql marks IsFeatured = 1, so a stray one is named in the failure. */
  featuredIds: [13, 16, 33, 34, 36, 39, 61, 62, 63, 64, 65, 66, 69, 76, 77, 82],
  partnerLinks: 318,
  /** How many programs use each page layout. */
  templates: { map: 42, charts: 63, context: 9 },
  /** Program photos: 67 files across 40 programs; the other 74 programs have none. */
  photos: 67,
  programsWithPhotos: 40,
  /** The charts layout, and the program the detail and write tests use. One photo. */
  ozone: {
    id: 41,
    name: 'Ozone (O3)',
    category: 'Air Quality',
    partners: 6,
    isFeatured: false,
    template: 'charts',
    photos: 1,
    /** Two measures, plus the sites-monitored-each-year chart. */
    chartPanels: 3,
    sitesPanels: 1,
  },
  /** The map layout. Four photos: the key photo and three in the gallery. */
  yellowCress: {
    id: 39,
    name: 'Tahoe Yellow Cress Monitoring',
    category: 'Uncommon and Sensitive Plants',
    template: 'map',
    photos: 4,
    chartPanels: 3,
    sitesPanels: 1,
  },
  /** The content layout, with one photo and no charts or map configured. */
  nearshoreHealth: {
    id: 76,
    name: 'Nearshore Human Health, E. coli Monitoring',
    category: 'Water Quality',
    partners: 4,
    template: 'context',
    photos: 1,
  },
  /** The content layout with no photo and one chart, from a JSON file: a page built from a threshold indicator. */
  standComposition: {
    id: 9681,
    name: 'Stand Composition and Age',
    category: 'Forest Structure',
    template: 'context',
    photos: 0,
    chartPanels: 1,
  },
  /** A page with no chart or map settings at all. */
  instreamFlow: {
    id: 9621,
    name: 'Instream Flow',
    category: 'Fisheries',
    template: 'context',
  },
  /** A climate page with a link back to its Climate Resilience Dashboard outcome. */
  /**
   * Lake level and lake surface temperature on one page; each was its own page (9913, 9914)
   * until Dec. 29, 2026.
   */
  lakeConditions: {
    id: 9939,
    name: 'Lake Conditions',
    category: 'Climate and Lake Conditions',
    climatePage: 'Lake Conditions',
    charts: ['Lake Tahoe water level', 'Mid-lake surface temperature'],
    oldIds: [9913, 9914],
    /** The gauge the lake level chart reads its most recent weeks from (the `live` setting). */
    levelSource: 'https://waterdata.usgs.gov/monitoring-location/USGS-10337000/',
    /** A page TRPA hosts on GitHub Pages, shown in a frame (the `embeds` setting). */
    embed: {
      title: 'Lake Tahoe Currents',
      src: 'https://trpa-agency.github.io/Monitoring/Currents/#layout=reel&color=temp',
      open: 'https://trpa-agency.github.io/Monitoring/Currents/',
    },
  },
  /** A charts page fed by three files extracted from a TRPA spreadsheet no service publishes. */
  affordableHousing: {
    id: 9926,
    name: 'Affordable and Workforce Housing',
    category: 'Demographics and Socioeconomics',
    charts: ['Units by jurisdiction and status', 'Units built each year since 2012', 'Existing units by housing type'],
  },
  /**
   * Traffic Volumes: a map page with two sets of sites. The state count stations are its own
   * sites layer; the SMART cameras, partner data a TRPA script loads to its own feature service,
   * are a second set (moreSites) with their own charts. The cameras were page 9931 until
   * Dec. 29, 2026.
   */
  trafficVolumes: {
    id: 64,
    name: 'Traffic Volumes',
    category: 'Transportation',
    service: 'https://maps.trpa.org/server/rest/services/Transportation_SMART/FeatureServer',
    /** Seeded points: 80 count stations and the 15 cameras the layer held when the seed was made. */
    stations: 80,
    cameras: 15,
    /** The two headings that split the charts, in page order. */
    headings: ['State count stations', 'SMART cameras'],
    /** The count stations' own chart; the sites-monitored-each-year chart is one more panel. */
    stationCharts: ['Winter traffic volume'],
    charts: [
      'Vehicles counted each day',
      'Vehicles by time of day',
      'Vehicles by class',
      'Vehicle speeds',
      'People walking and biking each day',
      'Safety events by type',
    ],
  },
  /** A map page on three small services: calcium sites as the sites, eDNA samples as an overlay. */
  calciumEdna: {
    id: 9932,
    name: 'Calcium and eDNA Sampling',
    category: 'Aquatic Invasive Species',
    sites: 77,
    /** The three measures; the sites-sampled-each-year chart makes four panels. */
    charts: ['Sites with the highest calcium, 2025', 'Average calcium by survey day', 'eDNA samples by agency'],
  },
  /** A charts page on two partner tables TRPA compiles: lodging reports and park visitor counts. */
  visitation: {
    id: 9933,
    name: 'Visitation and Lodging',
    category: 'Demographics and Socioeconomics',
    partners: 7,
    charts: [
      'Room nights rented each year, by jurisdiction',
      'Room nights rented each year, by lodging type',
      'Hotel and motel occupancy by month',
      'Sand Harbor visitors by season',
      'Sand Harbor visitors by month',
    ],
  },
  /** A charts page on a table with a row a month and a column a service, the month as text. */
  transitRidership: {
    id: 9934,
    name: 'Transit Ridership',
    category: 'Transportation',
    partners: 4,
    charts: ['Rides each month, by service', 'Rides each year, by service', 'Rides by month of the year'],
    /** The six service columns, in the order the charts stack them. */
    services: ['TTD fixed routes', 'TART fixed routes', 'TART Connect', 'Lake Link', 'TTD paratransit', 'TART paratransit'],
  },
  /** A charts page on one table of counts from three sources, each charted as shares. */
  modeShare: {
    id: 9935,
    name: 'Travel Mode Share',
    category: 'Transportation',
    partners: 1,
    charts: ['Mode share in TRPA travel surveys', 'Mode share in Replica', 'Mode share in LOCUS'],
    sources: ['Survey', 'Replica', 'LOCUS'],
  },
  /** A charts page on a table with a Year column and a Month column, read as one date axis. */
  effectivePopulation: {
    id: 9936,
    name: 'Effective Population',
    category: 'Transportation',
    partners: 1,
    charts: ['People in the Region on an average day', 'Average day by month of the year', 'Average day in July, the busiest month', 'Average day in each year'],
  },
  /** A map page on a layer of line segments kept by hand: agency names spelled several ways. */
  bikePedNetwork: {
    id: 9937,
    name: 'Bicycle and Pedestrian Network',
    category: 'Transportation',
    partners: 9,
    charts: [
      'Miles by type of facility',
      'Miles by the agency that maintains them',
      'Miles built each year, by type',
      'Snow removal on paths and sidewalks',
      'Proposed miles by type of facility',
    ],
  },
  /** A charts page on a design, not measurements: files made from the plot network design record. */
  forestPlots: {
    id: 9938,
    name: 'Forest Plot Network',
    category: 'Forest Structure',
    partners: 1,
    charts: ['Planned plots by forest type', 'Forest the plots represent', 'Expected margin of error for a forest type'],
    files: ['planned-plots.json', 'frame-acres.json', 'margin-of-error.json'],
  },
  airQualityPrograms: 8,
  unknownId: 999999,
  /** GET /summary, and the totals in the home page hero. */
  summary: { programs: 114, categories: 15, mappedSites: 1842, partners: 61, photos: 67 },
  /** GET /monitoring-sites: one point per site, and one per mapped area or line. */
  sites: { total: 1842, site: 881, area: 927, line: 34 },
  /** Three categories the home page tests open. Folder is the /category/:folder address. */
  airQuality: { name: 'Air Quality', folder: 'air-quality', programs: 8, sites: 30 },
  waterQuality: { name: 'Water Quality', folder: 'water-quality', programs: 12, sites: 107 },
  /** One program and no mapped sites. */
  recreation: { name: 'Recreation', folder: 'recreation', programs: 1, sites: 0, program: 'Recreation Threshold Monitoring' },
  /**
   * Category addresses from before Dec. 29, 2026, when the categories were matched to the Draft
   * Master List, and the folder each goes to. Biodiversity was split, so it goes to the topics.
   */
  movedCategories: {
    'soil-conservation': 'soils',
    'transportation-and-sustainable-communities': 'transportation',
    demographics: 'demographics-and-socioeconomics',
    'housing-and-economy': 'demographics-and-socioeconomics',
  },
  splitCategory: 'biodiversity',
  /** The category pages that were under Biodiversity are under now, by program id. */
  regrouped: { 63: 'Fisheries', 2: 'Wildlife', 39: 'Uncommon and Sensitive Plants', 17: 'Forest Structure', 40: 'Transportation' },
  /** A Water Quality program with mapped sites, for the program hover. */
  periphyton: { id: 13, name: 'Periphyton', sites: 54 },
} as const;

/** Rows the unfiltered All Programs list shows before "Show all" (PROGRAM_LIST_CAP in program-list.ts). */
export const LIST_CAP = 12;

/** The home page sections, in page order, with the nav item that scrolls to each. */
export const HOME_SECTIONS = [
  { id: 'categories', nav: 'Topics', heading: 'Programs by Topic' },
  { id: 'sites', nav: 'Sites', heading: 'Monitoring Sites' },
  { id: 'all-programs', nav: 'All Programs', heading: 'All Programs' },
  { id: 'about', nav: 'About', heading: 'About Monitoring' },
] as const;

/** The face of Ecology's LT Info theme, which the app uses (data-theme="ltinfo" on html). */
export const THEME = 'ltinfo';
export const FONT_FAMILY = 'Lexend Deca';
export const FONT_PATTERN = /Lexend Deca/;

/** True once the theme face's files have arrived, not only been asked for. */
export async function fontLoaded(page: Page): Promise<boolean> {
  return page.evaluate(async (family) => {
    await document.fonts.ready;
    return [...document.fonts].some(
      (face) => face.family.replace(/["']/g, '') === family && face.status === 'loaded',
    );
  }, FONT_FAMILY);
}

/**
 * What a color token resolves to on the page, as the browser writes a computed color
 * (rgb(...) or color(display-p3 ...)), so it compares equal to toHaveCSS values.
 */
export async function resolvedColor(page: Page, token: string): Promise<string> {
  return page.evaluate((name) => {
    const probe = document.createElement('span');
    probe.style.backgroundColor = `var(${name})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  }, token);
}

/**
 * How long a data panel may take to leave "loading". The panels read the TRPA
 * map service, a live server outside the sandbox.
 */
// Two minutes: the map service is live and its speed varies; the daily ozone layer alone is
// about 9 pages of 2,000 rows, and a page has taken 7 seconds on a slow day.
export const PANEL_TIMEOUT_MS = 120_000;

interface ConsoleFixtures {
  /**
   * Staff mode (the layout control, Program Settings, the layout column and filter, the
   * connection footer). On for most tests, which exercise those controls; visitor.spec.ts turns
   * it off to check what the public sees.
   */
  staff: boolean;
  /** Console errors a test expects. Anything else fails the test. */
  allowedConsoleErrors: RegExp[];
  /** Every console error and uncaught exception the page has raised so far. */
  consoleErrors: string[];
}

export const test = base.extend<ConsoleFixtures>({
  // Navigation waits for the document, not the load event. Load also waits on images from
  // outside hosts (LT Info key photos have taken 18 seconds), which would fail a test for
  // their speed; every test waits for what the reader sees instead.
  staff: [true, { option: true }],

  page: async ({ page, staff }, use) => {
    if (staff) await page.addInitScript(() => window.localStorage.setItem('mon-staff', '1'));
    const goto = page.goto.bind(page);
    page.goto = (url, options) => goto(url, { waitUntil: 'domcontentloaded', ...options });
    await use(page);
  },

  allowedConsoleErrors: [[], { option: true }],

  // Automatic: every browser test collects errors, and fails after its last
  // step if one arrived that the test did not list as expected. Warnings (the
  // esa-select deprecation notice, for one) are not errors and are ignored.
  consoleErrors: [
    async ({ page, allowedConsoleErrors }, use) => {
      const errors: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') {
          errors.push(`${message.text()} [${message.location().url}]`);
        }
      });
      page.on('pageerror', (error) => errors.push(`uncaught: ${error.message}`));

      await use(errors);

      const unexpected = errors.filter(
        (line) => !allowedConsoleErrors.some((pattern) => pattern.test(line)),
      );
      expect(unexpected, 'console errors the test did not expect').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
