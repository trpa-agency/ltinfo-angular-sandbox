// The "No Data" block: which holes in a record count as a gap, on a date axis and on a year
// axis, and what the chart draws for one. These run in Node against the pure chart code, with
// no browser and no map service, so the rule is tested on records made here rather than on
// whatever a service holds today.
import { expect, test } from '@playwright/test';

import type { ChartSpec } from '../src/app/lib/chart/types';
import { type Measure, measureChartSpec } from '../src/app/lib/measures';
import { profileChartSpec } from '../src/app/lib/site-profile';
import { DEFAULT_VEGA_THEME, GAP_LABEL, chartDescription, chartGaps, vegaLiteSpec } from '../src/app/lib/vega-spec';

const DAY = 86_400_000;
const iso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** A daily record from March 1, 2025: one point a day for each run of [first day, last day]. */
function daily(runs: [number, number][], overrides: Partial<ChartSpec> = {}): ChartSpec {
  const start = Date.UTC(2025, 2, 1);
  const points = runs.flatMap(([from, to]) =>
    Array.from({ length: to - from + 1 }, (_, i) => ({ x: iso(start + (from + i) * DAY), y: 100 + i })),
  );
  return { title: 'Daily count', type: 'line', xKind: 'time', xLabel: 'Date', series: [{ name: 'Count', points }], ...overrides };
}

/** A yearly record: one point for each year listed. */
function yearly(years: number[], overrides: Partial<ChartSpec> = {}): ChartSpec {
  return {
    title: 'Yearly count',
    type: 'line',
    xKind: 'linear',
    xLabel: 'Year',
    series: [{ name: 'Count', points: years.map((x) => ({ x, y: 10 })) }],
    ...overrides,
  };
}

/** A yearly record as bars: one band for each year listed, in the order listed. */
function yearBars(years: (number | string)[], overrides: Partial<ChartSpec> = {}): ChartSpec {
  return {
    title: 'Yearly count',
    type: 'bar',
    xKind: 'band',
    categories: years.map(String),
    series: [{ name: 'Count', points: years.map((x) => ({ x: String(x), y: 10 })) }],
    ...overrides,
  };
}

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);
/** 2010 to 2015, then nothing until 2023. */
const HOLED_YEARS = [...range(2010, 2015), 2023, 2024];

type Json = Record<string, unknown>;
const layersOf = (spec: ChartSpec, width = 800): Json[] =>
  (vegaLiteSpec(spec, DEFAULT_VEGA_THEME, { width }) as unknown as { layer: Json[] }).layer;
const datasetsOf = (spec: ChartSpec): { long: Json[]; wide: Json[] } =>
  (vegaLiteSpec(spec, DEFAULT_VEGA_THEME, { width: 800 }) as unknown as { datasets: { long: Json[]; wide: Json[] } }).datasets;
const markOf = (layer: Json): Json => layer['mark'] as Json;

test.describe('Which holes in a record are gaps', () => {
  test('two months missing from a daily record is a gap; five days is not', () => {
    // Days 0 to 40, then 100 to 180: sixty days with nothing between.
    const holed = daily([
      [0, 40],
      [100, 180],
    ]);
    expect(chartGaps(holed)).toEqual([{ from: '2025-04-10', to: '2025-06-09', share: 60 / 180, step: DAY }]);

    // Days 0 to 90, then 96 to 180: a short outage is under four percent of the record.
    expect(
      chartGaps(
        daily([
          [0, 90],
          [96, 180],
        ]),
      ),
    ).toEqual([]);
  });

  test('a record with no hole, or too few values to have a usual step, has none', () => {
    expect(chartGaps(daily([[0, 180]]))).toEqual([]);
    expect(
      chartGaps(
        daily([
          [0, 1],
          [100, 101],
        ]),
      ),
    ).toEqual([]);
  });

  test('a year line chart marks a missing year, measured against the usual step of its own record', () => {
    expect(chartGaps(yearly(HOLED_YEARS))).toEqual([{ from: '2015', to: '2023', share: 8 / 14, step: 1 }]);
    // One year missing from a yearly record is a gap, however small a share of the axis it is.
    expect(chartGaps(yearly([...range(1960, 1990), ...range(1992, 2024)]))).toEqual([{ from: '1990', to: '1992', share: 2 / 64, step: 1 }]);
    expect(chartGaps(yearly(range(2010, 2024)))).toEqual([]);
    // A census every ten years has no gap: ten years is its usual step.
    expect(chartGaps(yearly([1980, 1990, 2000, 2010, 2020]))).toEqual([]);
    // A survey every five years that skipped a round has one.
    expect(chartGaps(yearly([1990, 1995, 2000, 2010, 2015, 2020]))).toEqual([{ from: '2000', to: '2010', share: 10 / 30, step: 5 }]);
    // Four values have no usual step to measure against.
    expect(chartGaps(yearly([2019, 2020, 2022, 2023]))).toEqual([]);
  });

  test('a year bar chart marks a missing year too, when its bands are years in order', () => {
    const missing2016 = [...range(2010, 2015), ...range(2017, 2024)];
    expect(chartGaps(yearBars(missing2016))).toEqual([{ from: '2015', to: '2017', share: 2 / 14, step: 1 }]);
    expect(chartGaps(yearBars(HOLED_YEARS, { type: 'stacked' }))).toHaveLength(1);
    // Years out of order (ranked by value, say) have no place to put a gap.
    expect(chartGaps(yearBars([...HOLED_YEARS].reverse()))).toEqual([]);
    // Bands that are not all years are categories.
    expect(chartGaps(yearBars([2010, 2011, 2012, 2013, 2020, 'Total']))).toEqual([]);
    expect(chartGaps(yearBars(['Spring', 'Summer', 'Fall', 'Winter', 'All']))).toEqual([]);
    // A line drawn on a band axis is left alone.
    expect(chartGaps(yearBars(HOLED_YEARS, { type: 'line' }))).toEqual([]);
  });

  test('a linear axis that is not years marks gaps only when asked', () => {
    const depths = [1, 2, 3, 4, 5, 20, 21];
    expect(chartGaps(yearly(depths))).toEqual([]);
    expect(chartGaps(yearly(depths, { gaps: true }))).toEqual([{ from: '5', to: '20', share: 15 / 20, step: 1 }]);
  });

  test('gaps can be turned off, and text categories and ranked bars never have them', () => {
    const runs: [number, number][] = [
      [0, 40],
      [100, 180],
    ];
    expect(chartGaps(daily(runs, { gaps: false }))).toEqual([]);
    expect(chartGaps(daily(runs, { xKind: 'band' }))).toEqual([]);
    expect(chartGaps(daily(runs, { type: 'bar', horizontal: true }))).toEqual([]);
    expect(chartGaps(yearly(HOLED_YEARS, { gaps: false }))).toEqual([]);
    expect(chartGaps(yearBars(HOLED_YEARS, { gaps: false }))).toEqual([]);
    expect(chartGaps(yearBars(HOLED_YEARS, { horizontal: true }))).toEqual([]);
  });

  test('a measure on a year field gets the marking with no setting, and a site profile keeps its own rule', () => {
    const rows = [...range(2010, 2015), ...range(2018, 2024)].map((Year) => ({ Year, Count: 5 }));
    const measure = (more: Partial<Measure> = {}): Measure => ({ title: 'Count', layer: 0, x: 'Year', y: 'Count', ...more }) as Measure;
    expect(chartGaps(measureChartSpec(measure(), rows))).toHaveLength(1);
    expect(chartGaps(measureChartSpec(measure({ type: 'bar' }), rows))).toHaveLength(1);
    expect(chartGaps(measureChartSpec(measure({ type: 'stacked' }), rows))).toHaveLength(1);
    // A year field set as a category is still a year axis.
    expect(chartGaps(measureChartSpec(measure({ type: 'bar', xType: 'category' }), rows))).toHaveLength(1);
    expect(chartGaps(measureChartSpec(measure({ type: 'bar', gaps: false }), rows))).toEqual([]);

    // A profile works out its holes against the years the other sites were surveyed.
    const record = HOLED_YEARS.map((year) => ({ year, value: 3, n: 1 }));
    expect(chartGaps(profileChartSpec('Site', record, record, null, {}))).toEqual([]);
  });

  test('a value that is null is not data: a gap is measured between real values', () => {
    const spec = daily([
      [0, 40],
      [100, 180],
    ]);
    spec.series[0].points.push({ x: '2025-05-01', y: null });
    expect(chartGaps(spec)).toHaveLength(1);
  });
});

test.describe('What a chart draws for a gap', () => {
  const holed = daily([
    [0, 40],
    [100, 180],
  ]);

  test('a line chart gets a gray block with the words on it, and the line stops at the gap', () => {
    const layers = layersOf(holed);
    const block = layers.find((layer) => markOf(layer)['type'] === 'rect')!;
    expect(markOf(block)['fill']).toBe(DEFAULT_VEGA_THEME.gapColor);
    expect((block['data'] as { values: Json[] }).values).toEqual([{ x: Date.UTC(2025, 3, 10) + DAY / 2, x2: Date.UTC(2025, 5, 9) - DAY / 2 }]);
    const words = layers.find((layer) => markOf(layer)['type'] === 'text' && markOf(layer)['text'] === GAP_LABEL)!;
    // A third of an 800 pixel chart has room for the words to run level.
    expect(markOf(words)['angle']).toBe(0);
    // The block covers the missing days: half a usual step in from the value on each side.
    // The block and its words sit under the line.
    const line = layers.findIndex((layer) => markOf(layer)['type'] === 'line');
    expect(layers.indexOf(block)).toBeLessThan(line);
    expect(layers.indexOf(words)).toBeLessThan(line);

    // One row with no value inside the gap breaks the line there.
    const breaks = datasetsOf(holed).long.filter((row) => row['y'] === null);
    expect(breaks).toEqual([{ x: (Date.UTC(2025, 3, 10) + Date.UTC(2025, 5, 9)) / 2, y: null, s: 'Count', o: 0 }]);
  });

  test('a narrow gap turns the words to run up the block', () => {
    // Days 0 to 150, then 160 to 180: ten days is 5.6 percent of the record, about 40 pixels.
    const narrow = daily([
      [0, 150],
      [160, 180],
    ]);
    expect(chartGaps(narrow)).toHaveLength(1);
    const words = layersOf(narrow).find((layer) => markOf(layer)['type'] === 'text' && markOf(layer)['text'] === GAP_LABEL)!;
    expect(markOf(words)['angle']).toBe(270);
  });

  test('a bar chart gets one placeholder band for the gap, between the bars on either side', () => {
    const bars = { ...holed, type: 'bar' as const };
    const { wide } = datasetsOf(bars);
    const at = wide.findIndex((row) => row['label'] === GAP_LABEL);
    // 41 days of bars, the gap, then 81 days of bars.
    expect(wide).toHaveLength(41 + 1 + 81);
    expect(at).toBe(41);
    const layers = layersOf(bars);
    const band = layers.find((layer) => markOf(layer)['type'] === 'bar' && markOf(layer)['fill'] === DEFAULT_VEGA_THEME.gapColor)!;
    expect((band['data'] as { values: Json[] }).values).toEqual([{ x: wide[at]['x'] }]);
    const words = layers.find((layer) => markOf(layer)['type'] === 'text' && markOf(layer)['text'] === GAP_LABEL)!;
    expect(markOf(words)['angle']).toBe(270);
  });

  test('a year line chart shades the missing years, not the two on either side, and stops the line', () => {
    const spec = yearly(HOLED_YEARS);
    const block = layersOf(spec).find((layer) => markOf(layer)['type'] === 'rect')!;
    expect((block['data'] as { values: Json[] }).values).toEqual([{ x: 2015.5, x2: 2022.5 }]);
    expect(datasetsOf(spec).long.filter((row) => row['y'] === null)).toEqual([{ x: 2019, y: null, s: 'Count', o: 0 }]);
    expect(chartDescription(spec)).toContain('No data between 2015 and 2023.');
  });

  test('one year missing from a record of decades is shaded, with no room for the words', () => {
    const layers = layersOf(yearly([...range(1960, 1990), ...range(1992, 2024)]), 320);
    expect(layers.some((layer) => markOf(layer)['type'] === 'rect')).toBe(true);
    expect(layers.some((layer) => markOf(layer)['text'] === GAP_LABEL)).toBe(false);
  });

  test('a year bar chart gets one placeholder band where the missing years would be', () => {
    const { wide } = datasetsOf(yearBars([...range(2010, 2015), ...range(2017, 2024)]));
    expect(wide.map((row) => row['label']).slice(5, 8)).toEqual(['2015', GAP_LABEL, '2017']);
    expect(wide).toHaveLength(14 + 1);
  });

  test('a year listed with no value inside a gap gives way to the placeholder band', () => {
    const spec = yearBars(range(2010, 2024));
    spec.series[0].points = spec.series[0].points.map((p) => (p.x === '2016' || p.x === '2017' ? { ...p, y: null } : p));
    const labels = datasetsOf(spec).wide.map((row) => row['label']);
    expect(labels.slice(5, 8)).toEqual(['2015', GAP_LABEL, '2018']);
    expect(labels).toHaveLength(13 + 1);
  });

  test('a chart with no gap draws nothing for one', () => {
    const layers = layersOf(daily([[0, 180]]));
    expect(layers.some((layer) => markOf(layer)['type'] === 'rect')).toBe(false);
    expect(layers.some((layer) => markOf(layer)['text'] === GAP_LABEL)).toBe(false);
    expect(datasetsOf(daily([[0, 180]])).long.every((row) => row['y'] !== null)).toBe(true);
  });

  test('the description read to screen readers names the gap', () => {
    expect(chartDescription(holed)).toContain('No data between April 10, 2025 and June 9, 2025.');
    expect(chartDescription(daily([[0, 180]]))).not.toContain('No data');
  });
});
