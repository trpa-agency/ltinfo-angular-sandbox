import {
  ChangeDetectionStrategy,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { Result } from 'vega-embed';

// The real Ecology Lit elements: esa-select for the pick and esa-button-toggle for
// Chart or Table. Imported once, for its side effect.
import '../../../ecology/ecology-elements.js';

import { EsaButton } from '../../ecology/esa-button';
import { EsaCard } from '../../ecology/esa-card';
import { EsaEmptyState } from '../../ecology/esa-empty-state';
import { formatValue } from '../../lib/chart/format';
import { csvFileName, toCsv } from '../../lib/csv';
import type { Attributes } from '../../lib/map-service';
import { layerUrl } from '../../lib/map-service';
import type { Measure, PanelSource } from '../../lib/measures';
import {
  ERROR_STATE,
  defaultPick,
  defaultPickOf,
  emptyStateText,
  measureChartSpec,
  measureColumns,
  measureView,
  pickChoices,
  pickedRows,
  picksOneAtATime,
  queryPanelRows,
  queryPickCounts,
} from '../../lib/measures';
import type { PanelState } from '../../lib/sites';
import { serviceLabel } from '../../lib/sites';
import type { VegaTheme } from '../../lib/vega-spec';
import {
  DEFAULT_VEGA_THEME,
  TOOLTIP_LABEL_FIELD,
  chartDescription,
  chartGaps,
  seriesStyle,
  tooltipValueField,
  vegaLiteSpec,
} from '../../lib/vega-spec';

/** A measure asked one pick value at a time: its choices, the one shown first, and that one's rows. */
interface FirstPick {
  rows: Attributes[];
  choices: string[];
  picked: string | undefined;
}

/** What a chart panel reports once its rows have arrived. */
export interface ChartPanelData {
  measure: Measure;
  /** The rows on the chart, in the table, and in the CSV: the picked value's rows, sorted and capped. */
  rows: Attributes[];
  /** Every row loaded for the measure, before the pick. Use this for record spans. */
  allRows?: Attributes[];
  /** The picked value, when the measure has a pick. */
  picked?: string;
}

type View = 'chart' | 'table';

interface Option {
  label: string;
  value: string;
}

/** The detail every Ecology form element sends with its "change" event. */
type EcologyChange = CustomEvent<{ value?: string | string[] }>;

interface TooltipRow {
  name: string;
  value: string;
  color: string;
  /** SVG path of the series shape, in a 12 by 12 box centered on 0,0. */
  path: string;
}

interface Tooltip {
  title: string;
  rows: TooltipRow[];
  /** The pointer position in the window, in CSS pixels. */
  left: number;
  top: number;
  /** Drawn to the left of the pointer, near the right edge of the window. */
  flip: boolean;
  /** Drawn above the pointer, near the bottom edge of the window. */
  above: boolean;
}

/** The point shapes of vega-spec.ts as paths, so a tooltip row shows the same shape as its line. */
const SHAPE_PATHS: Record<string, string> = {
  circle: 'M-5,0a5,5 0 1,0 10,0a5,5 0 1,0 -10,0',
  square: 'M-4.5,-4.5h9v9h-9z',
  'triangle-up': 'M0,-5.2L5.4,4.2H-5.4z',
  diamond: 'M0,-5.8L5.8,0L0,5.8L-5.8,0z',
  'triangle-down': 'M0,5.2L5.4,-4.2H-5.4z',
};

/** CSS custom properties the chart theme is read from, with the LT Info values as fallbacks. */
const SERIES_TOKENS = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `--color-background-dataviz-categorical-${n}`);

/** Stevens 4 (src/styles/_palettes.scss), strongest first, for charts with four series or fewer. */
const FEW_SERIES_TOKENS = [4, 2, 1, 3].map((n) => `--mon-stevens4-${n}`);

let nextId = 0;

/**
 * Resolves once the chart font is usable, or after a short wait. Vega sizes axes and
 * legends from measured text, so a chart drawn before the web font arrives would leave
 * too little room for its labels.
 */
const fontsWaited = new Map<string, Promise<void>>();
function fontReady(theme: VegaTheme): Promise<void> {
  const key = `${theme.fontSize}px ${theme.fontFamily}`;
  let wait = fontsWaited.get(key);
  if (!wait) {
    const loads = Promise.all([document.fonts.load(key), document.fonts.load(`500 ${key}`)]).then(
      () => undefined,
      () => undefined,
    );
    wait = Promise.race([loads, new Promise<void>((resolve) => setTimeout(resolve, 1500))]);
    fontsWaited.set(key, wait);
  }
  return wait;
}

/*
 * The measurement panel: one measure from a program's DashboardConfig.measures, drawn
 * as a Vega-Lite chart with a table view and a CSV download of the same rows.
 *
 * Ported from mon-chart-panel in the LT Info Monitoring Dashboard repo. The chart
 * itself is a Vega-Lite spec built by lib/vega-spec.ts and drawn by vega-embed, which
 * is loaded on demand so pages without a chart do not carry it.
 *
 * Contract: the inputs and outputs below, and data-state on the host. The host reads
 * loading until the first chart is drawn, then ready, empty, or error.
 */
@Component({
  selector: 'app-chart-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Contract: the host element always carries data-state = loading | ready | empty | error.
  host: {
    '[attr.data-state]': 'state()',
    '[attr.data-rows]': 'state() === "ready" ? rows().length : null',
    // How many "No Data" blocks the chart draws, for the tests.
    '[attr.data-gaps]': 'state() === "ready" ? gaps() : null',
  },
  // esa-select and esa-button-toggle are Lit elements, which Angular does not know.
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  imports: [EsaButton, EsaCard, EsaEmptyState],
  templateUrl: './chart-panel.html',
  styleUrl: './chart-panel.scss',
})
export class ChartPanel {
  /** One measure from the program's DashboardConfig.measures. */
  readonly measure = input.required<Measure>();
  /** Program name, used in the CSV file name. */
  readonly programName = input.required<string>();
  /** Set for the "sites monitored each year" chart; null for an ordinary measure. */
  readonly source = input<PanelSource | null>(null);
  /** Overrides the empty-state wording. */
  readonly emptyText = input<{ title: string; description: string } | null>(null);

  /** Fires each time rows are loaded (first load and after a pick change). */
  readonly loaded = output<ChartPanelData>();
  /** Fires when the panel reaches ready, empty, or error. */
  readonly settled = output<PanelState>();

  /** loading, ready, empty, or error; mirrored to data-state on the host. */
  protected readonly state = signal<PanelState>('loading');
  /** The rows have arrived and there is something to show; the chart may still be drawing. */
  protected readonly hasData = signal(false);
  protected readonly view = signal<View>('chart');
  protected readonly picked = signal<string | undefined>(undefined);
  protected readonly tooltip = signal<Tooltip | null>(null);

  protected readonly errorText = ERROR_STATE;
  protected readonly viewOptions: Option[] = [
    { label: 'Chart', value: 'chart' },
    { label: 'Table', value: 'table' },
  ];
  protected readonly descriptionId = `chart-panel-desc-${(nextId += 1)}`;

  // A parent that rebuilds the measure object on every render (sitesPerYearMeasure(cfg)
  // in a template, say) must not start a new request each time, so the inputs are
  // compared by content.
  private readonly request = computed(() => JSON.stringify([this.measure(), this.source()]));
  /** The measure the current rows were asked for. */
  protected readonly current = computed<Measure>(() => {
    this.request();
    return untracked(this.measure);
  });

  /** Every row loaded, before the pick. For a measure asked one pick value at a time, the picked value's rows. */
  private readonly all = signal<Attributes[]>([]);
  /**
   * The choices of a measure asked one pick value at a time (pickQuery), which come from their
   * own small request; null for every other measure, whose choices are read from its rows.
   */
  private readonly pickList = signal<string[] | null>(null);
  /** Rows already fetched for a pick value, so going back to it does not ask again. */
  private readonly pickCache = new Map<string, Attributes[]>();
  /** Counts pick changes, so an answer for an earlier pick, or an earlier measure, is dropped. */
  private pickRun = 0;
  protected readonly choices = computed(() => this.pickList() ?? pickChoices(this.current(), this.all()));
  protected readonly pickOptions = computed<Option[]>(() => this.choices().map((c) => ({ label: c, value: c })));
  /** The rows shown: the picked value's rows, sorted and capped by the measure. */
  protected readonly rows = computed(() => {
    const m = this.current();
    const all = this.all();
    return measureView(m, this.pickList() ? all : pickedRows(m, all, this.picked()));
  });
  protected readonly columns = computed(() => measureColumns(this.current()));
  /** Table cells as text, built once per row set. */
  protected readonly cells = computed(() => {
    const columns = this.columns();
    const format = this.current().format;
    return this.rows().map((r) =>
      columns.map((c) => (c.num ? formatValue(r[c.field], c.format ?? format) : r[c.field] == null ? '' : String(r[c.field]))),
    );
  });
  private readonly chart = computed(() => measureChartSpec(this.current(), this.rows()));
  protected readonly description = computed(() => chartDescription(this.chart()));
  protected readonly gaps = computed(() => chartGaps(this.chart()).length);
  protected readonly empty = computed(() => this.emptyText() ?? emptyStateText(this.current()));
  protected readonly sourceUrl = computed(() => {
    const m = this.current();
    return m.sourceHref ?? m.csv ?? m.json ?? layerUrl(m.layer ?? '', m.service);
  });
  protected readonly sourceLabel = computed(() => {
    const m = this.current();
    const file = m.csv ?? m.json;
    if (m.sourceLabel) return m.sourceLabel;
    return file ? `Data file ${decodeURIComponent(file.split('/').pop() || file)}` : `${serviceLabel(m.service)}, layer ${m.layer}`;
  });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly chartEl = viewChild<ElementRef<HTMLElement>>('chart');
  /** Width of the chart container in CSS pixels: null until measured, 0 while it is hidden. */
  private readonly width = signal<number | null>(null);
  private embedded: Result | null = null;
  private drawing: Promise<void> = Promise.resolve();
  private drawId = 0;
  private destroyed = false;

  constructor() {
    // Load the rows whenever the measure or its source changes.
    effect((onCleanup) => {
      this.request();
      const measure = untracked(this.measure);
      const source = untracked(this.source);
      let stale = false;
      onCleanup(() => {
        stale = true;
      });
      untracked(() => {
        this.state.set('loading');
        this.hasData.set(false);
        this.all.set([]);
        this.picked.set(undefined);
        this.pickList.set(null);
        this.tooltip.set(null);
      });
      this.pickCache.clear();
      this.pickRun += 1;
      // A measure asked one pick value at a time: the choices first, then the rows of the one shown.
      const rows: Promise<Attributes[] | FirstPick> =
        source || !picksOneAtATime(measure) ? queryPanelRows(measure, source) : this.queryFirstPick(measure);
      rows.then(
        (result) => {
          if (stale || this.destroyed) return;
          if (Array.isArray(result)) this.receive(measure, result);
          else this.receive(measure, result.rows, result);
        },
        (err: unknown) => {
          if (stale || this.destroyed) return;
          console.warn(`${measure.title}: ${err instanceof Error ? err.message : String(err)}`);
          this.settle('error');
        },
      );
    });

    // Follow the width of the chart container. The first size is taken at once;
    // later changes wait for the resize to pause.
    effect((onCleanup) => {
      const el = this.chartEl()?.nativeElement;
      if (!el) {
        // The container is gone (a reload, or an empty or error state): drop its chart.
        this.width.set(null);
        this.dispose();
        return;
      }
      let timer: ReturnType<typeof setTimeout> | undefined;
      const observer = new ResizeObserver((entries) => {
        const w = Math.floor(entries[entries.length - 1].contentRect.width);
        clearTimeout(timer);
        if (!untracked(this.width) || w === 0) this.width.set(w);
        else timer = setTimeout(() => this.width.set(w), 120);
      });
      observer.observe(el);
      onCleanup(() => {
        clearTimeout(timer);
        observer.disconnect();
      });
    });

    // Draw the chart when its rows, its container, or the container's width change.
    effect(() => {
      const el = this.chartEl()?.nativeElement;
      const width = this.width();
      if (!el || !this.hasData() || width == null) return;
      const chart = this.chart();
      if (width === 0) {
        // Measured, and not laid out (table view, or a hidden tab): there is no chart to
        // wait for, so a panel that is still loading settles now and draws when it is shown.
        if (untracked(this.state) === 'loading') untracked(() => this.settle('ready'));
        return;
      }
      untracked(() => this.draw(el, chart, width));
    });

    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.dispose();
    });
  }

  /** Cancels any queued draw and releases the Vega view with its listeners and timers. */
  private dispose(): void {
    this.drawId += 1;
    this.embedded?.finalize();
    this.embedded = null;
  }

  /** The choices of a pickQuery measure, and the rows of the one shown first. */
  private async queryFirstPick(measure: Measure): Promise<FirstPick> {
    const counts = await queryPickCounts(measure);
    const choices = counts.map((c) => c.value);
    const picked = defaultPickOf(measure, counts);
    const rows = picked == null ? [] : await queryPanelRows(measure, null, {}, picked);
    return { rows, choices, picked };
  }

  /** `byPick` is given for a measure asked one pick value at a time: its choices and the one the rows are for. */
  private receive(measure: Measure, all: Attributes[], byPick?: { choices: string[]; picked: string | undefined }): void {
    const picked = byPick ? byPick.picked : defaultPick(measure, all, pickChoices(measure, all));
    if (byPick) {
      this.pickList.set(byPick.choices);
      if (picked != null) this.pickCache.set(picked, all);
    }
    this.all.set(all);
    this.picked.set(picked);
    this.view.set('chart');
    this.emitLoaded();
    if (!this.rows().length) {
      this.settle('empty');
      return;
    }
    // The chart container is rendered now; the draw effect settles the panel as ready.
    this.hasData.set(true);
  }

  private emitLoaded(): void {
    this.loaded.emit({ measure: this.current(), rows: this.rows(), allRows: this.all(), picked: this.picked() });
  }

  private settle(state: Exclude<PanelState, 'loading'>): void {
    if (state !== 'ready') this.hasData.set(false);
    this.state.set(state);
    this.settled.emit(state);
  }

  /** Queues a draw. Draws run one at a time, and a draw that has been overtaken is skipped. */
  private draw(el: HTMLElement, chart: ReturnType<typeof measureChartSpec>, width: number): void {
    const id = (this.drawId += 1);
    this.drawing = this.drawing.then(async () => {
      if (id !== this.drawId) return;
      try {
        // vega-embed brings Vega and Vega-Lite with it; the import keeps all three out of the initial bundle.
        const { default: embed } = await import('vega-embed');
        const theme = this.theme(chart.series.length);
        await fontReady(theme);
        if (id !== this.drawId) return;
        const spec = vegaLiteSpec(this.resolvedColors(chart), theme, { width });
        this.tooltip.set(null);
        this.embedded?.finalize();
        this.embedded = null;
        if (!el.isConnected) return;
        const result = await embed(el, spec, {
          renderer: 'svg',
          actions: false,
          defaultStyle: false,
          // 1 is vega.Error: quiet about the hover layer's empty extent while nothing is hovered.
          logLevel: 1,
          tooltip: (_handler: unknown, event: MouseEvent, item: unknown, value: unknown) =>
            this.showTooltip(chart, event, item, value),
        });
        if (this.destroyed || !el.isConnected) {
          result.finalize();
          return;
        }
        this.embedded = result;
        if (this.state() === 'loading' && this.hasData()) this.settle('ready');
      } catch (err) {
        if (this.destroyed) return;
        console.error(`${chart.title}: the chart could not be drawn.`, err);
        if (this.state() === 'loading') this.settle('error');
      }
    });
  }

  /**
   * A series color as Vega needs it: a var(--token, fallback) expression read from the tokens in
   * effect on this element, anything else as given.
   */
  private resolveColor(value: string | undefined): string | undefined {
    const m = value ? /^var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)$/.exec(value.trim()) : null;
    if (!m) return value;
    return getComputedStyle(this.host.nativeElement).getPropertyValue(m[1]).trim() || m[2]?.trim() || undefined;
  }

  /** The chart with each fixed series color resolved to a real color. */
  private resolvedColors(chart: ReturnType<typeof measureChartSpec>): ReturnType<typeof measureChartSpec> {
    return { ...chart, series: chart.series.map((s) => (s.color ? { ...s, color: this.resolveColor(s.color) } : s)) };
  }

  /**
   * The chart theme from the design tokens in effect on this element. Series colors are Stevens 4
   * for a chart with four series or fewer, else the categorical role (Stevens 9).
   */
  private theme(seriesCount: number = SERIES_TOKENS.length): VegaTheme {
    const css = getComputedStyle(this.host.nativeElement);
    const token = (name: string, fallback: string): string => css.getPropertyValue(name).trim() || fallback;
    const d = DEFAULT_VEGA_THEME;
    const slots = seriesCount <= FEW_SERIES_TOKENS.length ? FEW_SERIES_TOKENS : SERIES_TOKENS;
    return {
      seriesColors: slots.map((name, i) => token(name, d.seriesColors[i])),
      // The --mon-chart tokens are set by the Monitoring Dashboard style; without it the theme's own grays stand.
      textColor: token('--mon-chart-text', token('--color-content-default-secondary', d.textColor)),
      titleColor: token('--color-content-default', d.titleColor),
      gridColor: token('--mon-chart-grid', token('--color-border-default-subtle', d.gridColor)),
      axisColor: token('--mon-chart-axis', token('--color-border-default', d.axisColor)),
      thresholdColor: token('--mon-standard', token('--color-content-default-secondary', d.thresholdColor)),
      gapColor: token('--color-background-elevation-sunken', d.gapColor),
      surfaceColor: token('--color-background-elevation-raised', d.surfaceColor),
      fontFamily: token('--typography-font-family-sans', d.fontFamily),
      fontSize: d.fontSize,
      titleFontSize: d.titleFontSize,
    };
  }

  /** Vega calls this on hover with the hovered item, and with no value when the pointer leaves. */
  private showTooltip(chart: ReturnType<typeof measureChartSpec>, event: MouseEvent, item: unknown, value: unknown): void {
    // With "nearest", the hovered item is a Voronoi cell that wraps the mark that wraps the row.
    let row = (item as { datum?: unknown } | null)?.datum as Record<string, unknown> | undefined;
    while (row && !(TOOLTIP_LABEL_FIELD in row) && row['datum']) row = row['datum'] as Record<string, unknown>;
    if (value == null || !row || !(TOOLTIP_LABEL_FIELD in row)) {
      this.tooltip.set(null);
      return;
    }
    const theme = this.theme(chart.series.length);
    const bars = chart.type === 'bar' || chart.type === 'stacked';
    const rows: TooltipRow[] = [];
    chart.series.forEach((s, i) => {
      const text = row[tooltipValueField(i)];
      if (text == null || text === '') return;
      const style = seriesStyle(i, theme, this.resolveColor(s.color));
      rows.push({ name: s.name, value: String(text), color: style.color, path: SHAPE_PATHS[bars ? 'square' : style.shape] });
    });
    // Beside the pointer, on whichever side has room in the window.
    this.tooltip.set({
      title: String(row[TOOLTIP_LABEL_FIELD]),
      rows,
      left: event.clientX,
      top: event.clientY,
      flip: event.clientX > window.innerWidth * 0.55,
      above: event.clientY > window.innerHeight * 0.6,
    });
  }

  protected onPick(event: Event): void {
    const value = (event as EcologyChange).detail?.value;
    if (typeof value !== 'string' || value === this.picked() || !this.choices().includes(value)) return;
    if (this.pickList()) {
      void this.switchPick(value);
      return;
    }
    this.picked.set(value);
    this.emitLoaded();
  }

  /**
   * A measure asked one pick value at a time: fetch the new value's rows (once), with the chart
   * on screen under the loading line meanwhile. A value whose rows do not arrive, or that has
   * none, goes back to the one shown, so the reader is never left without the pick.
   */
  private async switchPick(value: string): Promise<void> {
    const measure = this.current();
    const run = (this.pickRun += 1);
    const before = this.picked();
    this.picked.set(value);
    this.tooltip.set(null);
    let rows = this.pickCache.get(value);
    if (!rows) {
      this.state.set('loading');
      try {
        rows = await queryPanelRows(measure, null, {}, value);
      } catch (err: unknown) {
        if (run !== this.pickRun || this.destroyed) return;
        console.warn(`${measure.title}, ${value}: ${err instanceof Error ? err.message : String(err)}`);
        rows = [];
      }
      if (run !== this.pickRun || this.destroyed) return;
      if (rows.length) this.pickCache.set(value, rows);
    }
    if (!measureView(measure, rows).length) {
      this.picked.set(before);
      this.settle('ready');
      return;
    }
    this.all.set(rows);
    this.emitLoaded();
    // The draw effect settles the panel once the new chart is up; a hidden chart (table view) has none to wait for.
    if (this.state() === 'loading' && this.view() !== 'chart') this.settle('ready');
  }

  protected onView(event: Event): void {
    const value = (event as EcologyChange).detail?.value;
    if (value === 'chart' || value === 'table') {
      this.tooltip.set(null);
      this.view.set(value);
    }
  }

  /** A CSV of exactly the rows shown, with the table's columns. */
  protected downloadCsv(): void {
    const text = toCsv(this.columns(), this.rows());
    const name = csvFileName([this.programName(), this.current().title, this.picked()]);
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
