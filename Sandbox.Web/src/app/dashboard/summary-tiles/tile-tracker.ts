import { Signal, computed, signal } from '@angular/core';

import type { ChartPanelData } from '../chart-panel/chart-panel';
import { Headline, measureHeadline } from '../../lib/headline';
import type { Measure } from '../../lib/measures';
import {
  PanelState,
  SitesSummary,
  Tile,
  initialTileState,
  recordYears,
  summaryTiles,
} from '../../lib/sites';

/** The key the templates give the first measure's chart (measureKey(0) in templates/program-data.ts). */
export const LEAD_CHART_KEY = 'measure-0';

/**
 * Folds what the data panels report into the summary tiles (the headline from the
 * first measure, Total sites, Active sites, and Record). A template makes one tracker,
 * hands every panel's (loaded) and (settled) output to it, and reads tiles().
 *
 * The same logic as the client script at the bottom of Program.astro in the
 * LT Info Monitoring Dashboard repo, with the panel events arriving as Angular
 * outputs instead of DOM events.
 */
export class TileTracker {
  private readonly sites = signal<SitesSummary | null>(null);
  private readonly sitesState = signal<PanelState>('loading');
  private readonly chartStates = signal<Readonly<Record<string, PanelState>>>({});
  private readonly years = signal<readonly number[]>([]);
  private readonly headline = signal<Headline | null>(null);
  /** The first chart has answered, with rows or without: the saved headline has done its job. */
  private readonly leadAnswered = signal(false);

  /** The tiles, recomputed whenever a panel reports. */
  readonly tiles: Signal<Tile[]>;

  /**
   * @param hasSiteSource the program has a sitesLayer or a mapLayer
   * @param chartKeys one key per chart panel on the page, the sites-per-year chart included
   * @param lead the program's first measure, which the headline tile reads; null when it has none
   * @param onlyMap on a page of more than one map, the name of the map whose sites are counted
   * @param saved the first measure's saved headline, shown until its chart answers; null when
   *   there is none for the measure as it stands (see SavedHeadlinesStore)
   */
  constructor(
    hasSiteSource: Signal<boolean>,
    chartKeys: Signal<readonly string[]>,
    private readonly lead: Signal<Measure | null> = signal(null),
    onlyMap: Signal<string | null> = signal(null),
    saved: Signal<Headline | null> = signal(null),
  ) {
    this.tiles = computed(() => {
      const keys = chartKeys();
      const states = this.chartStates();
      return summaryTiles({
        ...initialTileState(hasSiteSource(), keys.length),
        sitesState: hasSiteSource() ? this.sitesState() : 'empty',
        sites: this.sites(),
        chartsPending: keys.filter((key) => (states[key] ?? 'loading') === 'loading').length,
        years: [...this.years()],
        // A headline from an earlier program is dropped when the first measure changes.
        // Until the first chart answers, the saved figure stands in for it. A chart that fails
        // or comes back empty takes the saved figure away with it: the header does not report
        // a number the page could not load.
        headline: this.lead() ? (this.leadAnswered() ? this.headline() : (this.headline() ?? saved())) : null,
        onlyMap: onlyMap(),
      });
    });
  }

  /** A chart's rows arrived. Month axes carry no year; dates, years, and spans like 2016-2019 do. */
  chartLoaded(data: ChartPanelData): void {
    if (data.measure === this.lead()) {
      this.headline.set(measureHeadline(data.measure, data.rows));
      this.leadAnswered.set(true);
    }
    if (data.measure.xType === 'month') return;
    this.addYears(recordYears(data.rows.map((row) => row[data.measure.x])));
  }

  /** A chart reached ready, empty, or error. */
  chartSettled(key: string, state: PanelState): void {
    this.chartStates.update((states) => ({ ...states, [key]: state }));
    if (key === LEAD_CHART_KEY && state !== 'loading') this.leadAnswered.set(true);
  }

  /** The sites or areas arrived. */
  sitesLoaded(summary: SitesSummary): void {
    this.sites.set(summary);
    this.sitesState.set(summary.total ? 'ready' : 'empty');
    this.addYears(summary.years);
  }

  /** The sites panel reached ready, empty, or error. Ready is recorded by sitesLoaded. */
  sitesSettled(state: PanelState): void {
    if (state === 'error' || state === 'empty') this.sitesState.set(state);
  }

  private addYears(found: readonly number[]): void {
    if (found.length === 0) return;
    this.years.update((years) => [...new Set([...years, ...found])]);
  }
}
