/*
 * page-legend.ts: one legend for a whole page. A page whose charts all draw the same things
 * (the stations of Criteria Pollutants) names and colors them once, above the charts, in place
 * of a legend under every chart. Each item keeps one place, so a station is the same color,
 * shape, and dash in every chart. Pure: no DOM, no Angular.
 *
 * A program's DashboardConfig.pageLegend (PageLegendConfig below) lists the items. A chart is
 * under the legend when its seriesLabel is the legend's label ("Station"); each of its series is
 * matched to an item by the item's name or one of its `match` values, against the series'
 * seriesBy value or its display name. A chart with a series the legend does not list keeps its
 * own legend, so nothing is drawn unnamed.
 *
 * An item with `site` is also on the page's map: `site` is the site's code there (or its name).
 * A pick on the map brings that item into focus in every chart, and a pick on the legend
 * selects the site on the map.
 */

export interface PageLegendItemConfig {
  /** What the page calls it, in the legend, the charts, and the tooltips. */
  name: string;
  /** The code (or name) of the site on the page's map this item is. Omit for an item not on the map. */
  site?: string;
  /** Other spellings of the same thing in the chart layers: a seriesBy value or a series name. */
  match?: string[];
  /** No longer monitored: listed in a second group, after the current ones. */
  past?: boolean;
}

/** DashboardConfig.pageLegend. */
export interface PageLegendConfig {
  /** The seriesLabel of the charts this legend stands for: "Station". Also the legend's own label. */
  label: string;
  /** The label of the group of past items. "Past" and the label in lowercase when omitted. */
  pastLabel?: string;
  items: PageLegendItemConfig[];
}

/** One item as the page draws it. */
export interface LegendEntry {
  name: string;
  /** Its place in the legend, from 0: the index of its color, shape, and dash in every chart. */
  slot: number;
  /** The code of its site on the map, or null. */
  site: string | null;
  past: boolean;
}

/** The legend's items with their places, in the order the settings list them. */
export function legendEntries(config: PageLegendConfig | null | undefined): LegendEntry[] {
  return (config?.items ?? []).map((item, slot) => ({
    name: item.name,
    slot,
    site: item.site ?? null,
    past: item.past === true,
  }));
}

/**
 * The legend item a chart series is: matched on its seriesBy value or its display name. Null
 * when the chart is not under the legend (another seriesLabel), or the legend does not list it.
 */
export function legendEntryFor(
  config: PageLegendConfig | null | undefined,
  seriesLabel: string | undefined,
  key: string,
  name: string,
): LegendEntry | null {
  if (!config || !seriesLabel || seriesLabel !== config.label) return null;
  const slot = config.items.findIndex(
    (item) => item.name === key || item.name === name || (item.match ?? []).some((m) => m === key || m === name),
  );
  return slot < 0 ? null : legendEntries(config)[slot];
}

/** The name of the legend item a map site is, by its code and then its name; null when it is not on the legend. */
export function focusForSite(config: PageLegendConfig | null | undefined, site: { code: string; name: string }): string | null {
  const items = config?.items ?? [];
  const found =
    items.find((item) => item.site != null && item.site !== '' && item.site === site.code) ??
    items.find((item) => item.site != null && (item.site === site.name || item.name === site.name));
  return found?.name ?? null;
}

/** The map site (its code, or its name) of the legend item in focus; null when it has none. */
export function siteForFocus(config: PageLegendConfig | null | undefined, name: string | null | undefined): string | null {
  if (!name) return null;
  return config?.items.find((item) => item.name === name)?.site ?? null;
}

/** How many colors the charts' categorical role has; a legend of more items goes round again with another shape. */
const LEGEND_COLORS = 8;

/**
 * The color of the legend item in place `slot`, as the design token the charts read for that
 * place, so a chip on the legend, a line in a chart, and a dot on the map are one color.
 */
export function legendColor(slot: number): string {
  return `var(--color-background-dataviz-categorical-${(slot % LEGEND_COLORS) + 1})`;
}

/**
 * The color of each legend item that is a site on the map, keyed by the site's code (or name):
 * what the map and the site list draw that site in, in place of its status color.
 */
export function legendSiteColors(config: PageLegendConfig | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of legendEntries(config)) if (entry.site) out[entry.site] = legendColor(entry.slot);
  return out;
}
