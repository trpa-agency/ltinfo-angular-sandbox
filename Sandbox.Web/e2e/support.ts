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
  programs: 84,
  /** The Draft Master List's 12 categories, plus Recreation, Scenic Resources, and Climate and Lake Conditions. */
  categories: 15,
  /**
   * The programs the Draft Master List marks Yes or Maybe under Featured (the featured list of
   * extra-categories.json), since Dec. 30, 2026. Forest Treatments (9942) is one of them and is
   * a placeholder page.
   */
  featured: 34,
  /** The 34 programs seed.sql marks IsFeatured = 1, so a stray one is named in the failure. */
  featuredIds: [
    2, 4, 6, 10, 12, 13, 14, 15, 33, 34, 36, 39, 43, 48, 49, 61, 62, 63, 64, 65, 66, 67, 68, 69, 76, 77, 78, 82, 9093, 9787, 9789,
    9790, 9797, 9942,
  ],
  partnerLinks: 249,
  /** How many programs use each page layout. */
  templates: { map: 28, charts: 44, context: 12 },
  /** Program photos: 66 files across 35 programs; the other 49 programs have none. */
  photos: 66,
  programsWithPhotos: 35,
  /**
   * Criteria Pollutants: the charts layout, and the program the detail and write tests use. LT
   * Info's Air Quality program (67) renamed, with the charts of the six pollutant pages (Ozone 41,
   * PM2.5 46, PM10 45, Carbon Monoxide 26, Nitrogen Dioxide 73, and Oxides of Nitrogen 42), which
   * were their own pages until Dec. 30, 2026. Two photos: the key photo and one in the gallery.
   */
  pollutants: {
    id: 67,
    name: 'Criteria Pollutants',
    category: 'Air Quality',
    partners: 8,
    firstPartner: 'Lake Tahoe Community College (LTCC)',
    isFeatured: true,
    template: 'charts',
    photos: 2,
    /** Twelve measures in the settings. */
    measures: 12,
    /**
     * Seven chart cards: one for each of the five pollutants with yearly and daily records (the
     * two share a card, behind a toggle), the emissions chart, and the stations-monitored-each-year
     * chart.
     */
    chartPanels: 7,
    sitesPanels: 1,
    /** The views each pollutant's card offers, by the card's title, in the order of its toggle. */
    views: {
      'Nitrogen dioxide at Stateline': ['Yearly average', 'Yearly peak', 'Daily'],
      'Ozone by station': ['Yearly', 'Daily'],
      'Fine particulate matter by station': ['Yearly', 'Daily'],
      'Particulate matter by station': ['Yearly', 'Daily'],
      'Carbon monoxide by station': ['Yearly', 'Daily'],
    },
    /**
     * The page legend: the six stations on the map, then the eight the yearly table still holds
     * a record for. Each has one color in every chart of the page.
     */
    stations: ['Stateline', 'South Lake Tahoe', 'Tahoe City', 'Incline Village', 'DL Bliss State Park', 'Lake Tahoe Community College'],
    pastStations: 8,
    /**
     * A station with a record in both ozone charts, the readings its profile shows, and the one
     * pollutant card it has no record in.
     */
    station: {
      name: 'Tahoe City',
      code: 'TC',
      readings: ['Ozone', 'PM2.5', 'Carbon monoxide'],
      missingFrom: 'Particulate matter by station',
    },
    /** A word only this program's name holds, for the search tests. */
    search: 'criteria',
    /** Another program of the same category, for the tests that move between them. */
    neighbor: 'Visibility',
    neighborId: 43,
    /**
     * The headings that group the charts by pollutant, in page order. Nitrogen dioxide leads:
     * its annual average is the one chart with a single latest value, so it is the headline.
     */
    headings: [
      'Nitrogen dioxide (NO2)',
      'Ozone (O3)',
      'Particulate matter 2.5 (PM2.5)',
      'Particulate matter 10 (PM10)',
      'Carbon monoxide (CO)',
      'Oxides of nitrogen (NOX)',
    ],
    /** The first chart, which the header's headline tile and the home page tile read. */
    leadChart: 'Nitrogen dioxide at Stateline',
    headlineLabel: 'NO2 (ppb)',
    /**
     * The cards whose Daily view offers a statistic, with the choices as the page names them. The
     * source table files each under several spellings, which the `merge` setting reads as one.
     */
    dailyChoices: {
      'Ozone by station': ['1-hour maximum', '8-hour maximum'],
      'Fine particulate matter by station': ['24-hour average', '24-hour maximum'],
      'Particulate matter by station': ['24-hour average', '24-hour maximum'],
      'Carbon monoxide by station': ['1-hour maximum', '8-hour maximum'],
    },
    oldIds: [41, 46, 45, 26, 73, 42],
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
  /**
   * The map layout, with one photo, no charts, and one map of two sets of sites: the California
   * and Nevada beaches, each a Lahontan Water Board feature service on ArcGIS Online. The two
   * sets are grouped together by the Water Board's advisory status, not by state.
   */
  nearshoreHealth: {
    id: 76,
    name: 'Nearshore Human Health, E. coli Monitoring',
    category: 'Water Quality',
    partners: 4,
    template: 'map',
    photos: 1,
    sitesPanels: 1,
    /** 23 California beaches and 6 Nevada beaches, seeded as mapped sites. */
    sites: 29,
    /**
     * The advisory statuses the page has a color for, in the order the list and legend show
     * them. Which of them are on the map changes with the samples. "Use Caution" is the wording
     * of the Water Board's earlier map; no beach had an advisory when the page was built.
     */
    statuses: ['Use Caution', 'No E. coli Advisory', 'No Recent Data'],
    /** The state names the source lines keep; they are no longer groups. */
    states: ['California beach', 'Nevada beach'],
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
  /**
   * Transit: the routes map and its chart, with the ridership charts (a table with a row a month
   * and a column a service, the month as text). The ridership charts were the Transit Ridership
   * page (9934) until Dec. 30, 2026.
   */
  transit: {
    id: 36,
    name: 'Transit',
    category: 'Transportation',
    partners: 4,
    /** The 21 routes, each a mapped line. */
    sites: 21,
    headings: ['Routes', 'Ridership'],
    ownCharts: ['Transit routes by provider'],
    charts: ['Rides each month, by service', 'Rides each year, by service', 'Rides by month of the year'],
    oldIds: [9934],
    /** The six service columns, in the order the charts stack them. */
    services: ['TTD fixed routes', 'TART fixed routes', 'TART Connect', 'Lake Link', 'TTD paratransit', 'TART paratransit'],
  },
  /**
   * Travel Behavior: vehicle miles traveled, with the mode share charts (one table of counts
   * from three sources, each charted as shares). The mode share charts were the Travel Mode
   * Share page (9935) until Dec. 30, 2026.
   */
  travelBehavior: {
    id: 69,
    name: 'Travel Behavior',
    category: 'Transportation',
    partners: 1,
    headings: ['Vehicle miles traveled', 'Mode share'],
    ownCharts: ['Vehicle miles traveled'],
    charts: ['Mode share in TRPA travel surveys', 'Mode share in Replica', 'Mode share in LOCUS'],
    sources: ['Survey', 'Replica', 'LOCUS'],
    oldIds: [9935],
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
    /** Made-up results under their own heading, from tools/make-sample-plot-results.py. Every title says so. */
    sampleCharts: [
      'Sample data: plots by seral stage and canopy cover',
      'Sample data: plots within the stand density limits',
      'Sample data: average trees per acre by seral stage',
      'Sample data: canopy cover measured two ways',
    ],
    sampleFiles: ['sample-seral-stage.json', 'sample-stand-density.json', 'sample-trees-per-acre.json', 'sample-canopy-cover.json'],
  },
  /**
   * The pages the Draft Master List combines, combined on Dec. 30, 2026: the page that stayed
   * and the pages it took in, whose addresses go to it now (COMBINED_PAGES in app.routes.ts).
   */
  combined: {
    43: [44],
    78: [9034],
    9797: [9796, 9798],
    63: [32],
    9790: [58, 9794, 17, 21, 18, 20, 19],
    69: [9935],
    36: [9934],
    54: [56, 57, 55, 53, 22, 52, 51, 50, 25, 24, 23],
    66: [11],
    4: [3],
    68: [9901, 9902, 9903],
  },
  /**
   * Uncommon and Sensitive Plants: a combined page with two maps (a chooser picks one), its
   * charts under three headings, and its text in parts, each under the name of the page it
   * came from. It was the Tahoe Draba page.
   */
  sensitivePlants: {
    id: 54,
    name: 'Uncommon and Sensitive Plants',
    category: 'Uncommon and Sensitive Plants',
    headings: ['Rare plants', 'Plant communities', 'Fens, marshes, and swamps'],
    charts: 10,
    maps: ['Rare plant subpopulations', 'Fen, marsh, and swamp assessment units'],
    /** The first part names of the description: the page's own text, then the pages it took in. */
    firstParts: ['Tahoe draba', 'Cup Lake draba'],
    /** Every part of the text: ten the description names, and two marshes only the approach names. */
    parts: 12,
    /** What the site count tile says it counts, on a page of two maps. */
    siteCountNote: 'Rare plant subpopulations map only',
    /** The four plants the two population charts offer. */
    plants: ['Tahoe draba', 'Cup Lake draba', 'Galena Creek rockcress', 'Long-petaled lewisia'],
  },
  /** Demographics: LT Info's Socio-Economic program (68), with the population, age, and race and ethnicity pages. */
  demographics: {
    id: 68,
    name: 'Demographics',
    category: 'Demographics and Socioeconomics',
    headings: ['Population', 'Age', 'Race and ethnicity'],
    charts: 7,
    maps: 2,
    /** The parts of its text carry the same names as the chart headings; three parts start open. */
    parts: ['Population', 'Age', 'Race and ethnicity'],
    /** "On this page" in the side navigation: the sections, and the chart groups inside Measurements. */
    outline: ['Measurements', 'Population', 'Age', 'Race and ethnicity', 'Sites', 'About This Program'],
  },
  /** The list programs with no data yet: a content page that says what it will show. */
  placeholders: [
    { id: 9940, name: 'AIS Fish Ecological Impact Study', category: 'Aquatic Invasive Species', featured: false },
    { id: 9941, name: 'Eyes on the Lake and Early Detection', category: 'Aquatic Invasive Species', featured: false },
    { id: 9942, name: 'Forest Treatments', category: 'Fire Dynamics', featured: true },
    { id: 28, name: 'East Shore Parking Counts', category: 'Transportation', featured: false },
  ],
  /** Forest Treatments is featured with no data yet, so it points to where its numbers are today. */
  forestTreatmentsLink: {
    id: 9942,
    text: 'EIP Project Tracker: Acres of Forest Fuels Reduction Treatment',
    href: 'https://eip.laketahoeinfo.org/eip-performance-measures/19',
  },
  airQualityPrograms: 2,
  unknownId: 999999,
  /**
   * The Lake Tahoe Info header and footer around every page (src/app/lib/ltinfo-shell.ts): where
   * the logo goes, the navy of the nav row and footer, the menu of LT Info sites in its order,
   * and the live dashboard the footer points to.
   */
  shell: {
    home: 'https://laketahoeinfo.org',
    navy: 'rgb(11, 31, 65)',
    siteName: 'Monitoring Dashboard',
    sites: [
      'LT Info Home',
      'Climate Resilience Dashboard',
      'EIP Project Tracker',
      'Lake Clarity Tracker',
      'Monitoring Dashboard',
      'Parcel Tracker',
      'Threshold Dashboard',
      'Transportation Tracker',
      'Projects',
      'Data Center',
      'News and Announcements',
    ],
    live: 'https://monitoring.laketahoeinfo.org/',
  },
  /** GET /summary, and the totals in the home page hero. */
  summary: { programs: 84, categories: 15, mappedSites: 1847, partners: 61, photos: 66 },
  /** GET /monitoring-sites: one point per site, and one per mapped area or line. */
  sites: { total: 1847, site: 886, area: 927, line: 34 },
  /** Three categories the home page tests open. Folder is the /category/:folder address. */
  airQuality: { name: 'Air Quality', folder: 'air-quality', programs: 2, sites: 6 },
  waterQuality: { name: 'Water Quality', folder: 'water-quality', programs: 11, sites: 136 },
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
  regrouped: { 63: 'Fisheries', 2: 'Wildlife', 39: 'Uncommon and Sensitive Plants', 9682: 'Forest Structure', 40: 'Transportation' },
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
  /**
   * Console errors a test expects. Anything else fails the test. In test.use, give one pattern
   * (join alternatives with |): Playwright reads a two-item array whose second item is an object
   * as a value and its options, so two patterns would arrive here as one, and not as a list.
   */
  allowedConsoleErrors: RegExp[];
  /** Every console error and uncaught exception the page has raised so far. */
  consoleErrors: string[];
}

/**
 * Errors raised inside a framed page from another site, which this app cannot fix and no test
 * here is about. Lake Tahoe Currents (framed on Lake Conditions) asks maps.trpa.gov for a
 * stylesheet, and that host had no DNS record on Dec. 30, 2026; the frame draws without it.
 * Take the line out when the Currents page stops asking, or the host goes live.
 */
const FRAMED_PAGE_ERRORS: RegExp[] = [/ERR_NAME_NOT_RESOLVED \[https:\/\/maps\.trpa\.gov\/assets\/trpa-tokens\.css\]/];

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
        (line) => ![...allowedConsoleErrors, ...FRAMED_PAGE_ERRORS].some((pattern) => pattern.test(line)),
      );
      expect(unexpected, 'console errors the test did not expect').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
