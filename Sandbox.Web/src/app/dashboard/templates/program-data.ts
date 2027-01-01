import type { DashboardConfig } from '../../api/models';
import type { EmbedConfig } from '../../lib/embeds';
import {
  Measure,
  MeasureCard,
  MeasureSpan,
  PanelSource,
  measureCards,
  panelSpans,
  sitesPerYearMeasure,
} from '../../lib/measures';
import type { PageLegendConfig } from '../../lib/page-legend';
import { legendSiteColors } from '../../lib/page-legend';
import type { FilterState, PageFilter } from '../../lib/page-filters';
import { applyFilters } from '../../lib/page-filters';
import { sitesPanelTitle, type SitesPanelConfig } from '../../lib/sites';

/** One map of a page: what the chooser calls it, and what its panel draws. */
export interface ProgramMap {
  title: string;
  config: SitesPanelConfig;
}

/** The key the tile tracker knows the sites-per-year chart by. */
export const SITES_PER_YEAR_KEY = 'sites-per-year';

/** The key the tile tracker knows the chart card whose first measure is number `index` by. */
export const measureKey = (index: number): string => `measure-${index}`;

/** House wording for a section with nothing to show: what is absent, then what the section will show. */
export const EMPTY_TEXT = {
  measurements: {
    title: 'No measurements loaded yet',
    description:
      'This section will show measurement charts from the TRPA map service, each with a table view and a CSV download.',
  },
  sitesPerYear: {
    title: 'No site records loaded yet',
    description: 'This section will show how many sites were monitored in each year of the record.',
  },
  partners: {
    title: 'No partners loaded yet',
    description: 'This section will show the partner organizations from Lake Tahoe Info.',
  },
  about: {
    title: 'No program description loaded yet',
    description:
      'This section will show the monitoring approach and program description from Lake Tahoe Info.',
  },
} as const;

/**
 * What the data panels of one program need, worked out once from its
 * DashboardConfig. The panels reload when an input object changes, so every
 * object here is built one time per config and then handed to the panels as is.
 */
export interface ProgramData {
  /** Every measure, in the order the settings list them. */
  measures: Measure[];
  /** One chart card per entry: a measure, or the measures that share a card as its views (Measure.view). */
  cards: MeasureCard[];
  /** The width of each card, from panelSpans over the cards' first measures. */
  spans: MeasureSpan[];
  /** The page's own legend for its charts, tied to its map; null when the program has none. */
  legend: PageLegendConfig | null;
  /** The first map. Null when the program has neither a sitesLayer nor a mapLayer. */
  sites: SitesPanelConfig | null;
  /** Every map on the page, the program's own first; more than one shows a chooser. */
  maps: ProgramMap[];
  /** The "sites monitored each year" chart, or null when the program has no sitesPerYear. */
  perYear: { measure: Measure; source: PanelSource } | null;
  /** One key per chart panel that will be on the page, for the tile tracker. */
  chartKeys: string[];
  /** The filters shown once above the map and charts; empty when the program has none. */
  filters: PageFilter[];
  /** Pages hosted elsewhere, each shown in a frame; empty when the program has none. */
  embeds: EmbedConfig[];
}

export function programData(
  name: string,
  color: string,
  config: DashboardConfig | null,
  chosen: FilterState = {},
): ProgramData {
  const filters = config?.filters ?? [];
  // A chosen filter reaches the map layer and each measure on the filter's layer. A panel it
  // does not reach keeps the same object, so it does not load again.
  const measures = (config?.measures ?? []).map((measure) => applyFilters(measure, filters, chosen));
  const mapLayer = config?.mapLayer ? applyFilters(config.mapLayer, filters, chosen) : undefined;
  const perYearConfig = config?.sitesPerYear;
  const perYear = perYearConfig
    ? {
        measure: sitesPerYearMeasure(perYearConfig),
        source: { kind: 'sites-per-year', config: perYearConfig } satisfies PanelSource,
      }
    : null;
  const own: SitesPanelConfig | null =
    config?.sitesLayer || config?.mapLayer
      ? {
          program: name,
          color,
          sitesLayer: config.sitesLayer,
          ...(config.moreSites?.length ? { moreSites: config.moreSites } : {}),
          mapLayer,
          overlays: config.overlays,
          siteProfile: config.siteProfile ?? null,
          // A page legend of stations colors each one the same on the map as in the charts.
          ...(config.pageLegend?.items?.some((item) => item.site) ? { siteColors: legendSiteColors(config.pageLegend) } : {}),
        }
      : null;
  // The page's other maps (moreMaps), each a panel of its own. A filter reaches their map layers too.
  const more: SitesPanelConfig[] = (config?.moreMaps ?? [])
    .filter((map) => map.sitesLayer || map.mapLayer)
    .map((map) => ({
      program: name,
      color,
      sitesLayer: map.sitesLayer,
      mapLayer: map.mapLayer ? applyFilters(map.mapLayer, filters, chosen) : undefined,
      overlays: map.overlays,
      siteProfile: null,
    }));
  const titles = (config?.moreMaps ?? []).filter((map) => map.sitesLayer || map.mapLayer).map((map) => map.title);
  const maps: ProgramMap[] = [
    ...(own ? [{ title: sitesPanelTitle(own), config: own }] : []),
    ...more.map((panel, index) => ({ title: titles[index] || sitesPanelTitle(panel), config: panel })),
  ];

  const cards = measureCards(measures);

  return {
    measures,
    cards,
    spans: panelSpans(cards.map((card) => measures[card.first])),
    legend: config?.pageLegend?.items?.length ? config.pageLegend : null,
    sites: maps[0]?.config ?? null,
    maps,
    perYear,
    // One key per card: the views of a card load one at a time, so only the one shown reports.
    chartKeys: [...cards.map((card) => measureKey(card.first)), ...(perYear ? [SITES_PER_YEAR_KEY] : [])],
    filters,
    embeds: config?.embeds ?? [],
  };
}
