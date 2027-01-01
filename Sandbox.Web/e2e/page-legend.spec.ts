// A page with one legend for all its charts: the stations of Criteria Pollutants are named and
// colored once for the page, a pick on the map or the legend brings one station forward in every
// chart, and the yearly and daily charts of one pollutant share a card. These run in Node against
// the pure code, on rows made here, so they do not depend on what a service holds today.
import { expect, test } from '@playwright/test';

import type { Measure } from '../src/app/lib/measures';
import { measureCards, measureChartSpec } from '../src/app/lib/measures';
import type { PageLegendConfig } from '../src/app/lib/page-legend';
import { focusForSite, legendColor, legendEntries, legendSiteColors, siteForFocus } from '../src/app/lib/page-legend';
import type { Site, SitesLayerConfig } from '../src/app/lib/sites';
import { siteListItems, sitesLayerSpec } from '../src/app/lib/sites';
import { DEFAULT_VEGA_THEME, FOCUS_PARAM, vegaLiteSpec } from '../src/app/lib/vega-spec';

const legend: PageLegendConfig = {
  label: 'Station',
  items: [
    { name: 'Stateline', site: 'STL', match: ['Stateline TRPA'] },
    { name: 'Tahoe City', site: 'TC' },
    { name: 'South Lake Tahoe', site: 'SLT', match: ['South Lake Tahoe Sandy Way'] },
    { name: 'Cave Rock', past: true },
  ],
};

const yearly: Measure = {
  title: 'Ozone by station',
  layer: 46,
  x: 'Year',
  y: 'Value',
  seriesBy: 'Site',
  seriesLabel: 'Station',
};

const daily: Measure = {
  title: 'Daily ozone by station',
  layer: 17,
  x: 'date',
  xType: 'date',
  y: 'value',
  seriesBy: 'id',
  seriesLabel: 'Station',
  seriesNames: { STL: 'Stateline', TC: 'Tahoe City' },
};

const yearlyRows = [
  { Year: 2001, Site: 'Cave Rock', Value: 3 },
  { Year: 2024, Site: 'Stateline TRPA', Value: 5 },
  { Year: 2025, Site: 'Stateline TRPA', Value: 6 },
  { Year: 2024, Site: 'Tahoe City', Value: 4 },
  { Year: 2025, Site: 'Tahoe City', Value: 4 },
];

test.describe('The page legend', () => {
  test('gives each item one place, in the order the settings list them', () => {
    expect(legendEntries(legend)).toEqual([
      { name: 'Stateline', slot: 0, site: 'STL', past: false },
      { name: 'Tahoe City', slot: 1, site: 'TC', past: false },
      { name: 'South Lake Tahoe', slot: 2, site: 'SLT', past: false },
      { name: 'Cave Rock', slot: 3, site: null, past: true },
    ]);
    expect(legendEntries(null)).toEqual([]);
  });

  test('names a series as the legend does, whatever the layer calls the station', () => {
    const spec = measureChartSpec(yearly, yearlyRows, legend);
    expect(spec.series.map((s) => s.name)).toEqual(['Cave Rock', 'Stateline', 'Tahoe City']);
  });

  test('gives a station the same place in a yearly chart and a daily one', () => {
    const fromYearly = measureChartSpec(yearly, yearlyRows, legend);
    const fromDaily = measureChartSpec(
      daily,
      [
        { date: '2025-01-01', id: 'TC', value: 40 },
        { date: '2025-01-01', id: 'STL', value: 42 },
      ],
      legend,
    );
    const slot = (spec: typeof fromYearly, name: string) => spec.series.find((s) => s.name === name)?.slot;
    expect(slot(fromYearly, 'Stateline')).toBe(0);
    expect(slot(fromDaily, 'Stateline')).toBe(0);
    expect(slot(fromYearly, 'Tahoe City')).toBe(1);
    expect(slot(fromDaily, 'Tahoe City')).toBe(1);
    expect(slot(fromYearly, 'Cave Rock')).toBe(3);
  });

  test('takes the legend off a chart whose series are all on the page legend', () => {
    expect(measureChartSpec(yearly, yearlyRows, legend).legend).toBe(false);
  });

  test('leaves a chart its own legend when it draws a station the page legend does not list', () => {
    const spec = measureChartSpec(yearly, [...yearlyRows, { Year: 2025, Site: 'Kings Beach', Value: 2 }], legend);
    expect(spec.legend).toBeUndefined();
    expect(spec.series.find((s) => s.name === 'Kings Beach')?.slot).toBeUndefined();
  });

  test('leaves a chart of something else alone', () => {
    const byClass: Measure = { ...yearly, seriesLabel: 'Vehicle class' };
    const spec = measureChartSpec(byClass, yearlyRows, legend);
    expect(spec.series.map((s) => s.name)).toEqual(['Cave Rock', 'Stateline TRPA', 'Tahoe City']);
    expect(spec.legend).toBeUndefined();
    expect(measureChartSpec(yearly, yearlyRows).legend).toBeUndefined();
  });

  test('finds the legend item of a map site by its code, and the site of an item', () => {
    expect(focusForSite(legend, { code: 'STL', name: 'Stateline' })).toBe('Stateline');
    expect(focusForSite(legend, { code: '', name: 'Tahoe City' })).toBe('Tahoe City');
    expect(focusForSite(legend, { code: 'XYZ', name: 'Somewhere else' })).toBeNull();
    expect(focusForSite(null, { code: 'STL', name: 'Stateline' })).toBeNull();
    expect(siteForFocus(legend, 'South Lake Tahoe')).toBe('SLT');
    expect(siteForFocus(legend, 'Cave Rock')).toBeNull();
    expect(siteForFocus(legend, null)).toBeNull();
  });
});

test.describe('A chart under a page legend', () => {
  const theme = DEFAULT_VEGA_THEME;
  const draw = (spec: ReturnType<typeof measureChartSpec>) => JSON.parse(JSON.stringify(vegaLiteSpec(spec, theme, { width: 800 })));

  test('colors each series by its place on the page legend, not its place in the chart', () => {
    const drawn = draw(measureChartSpec(yearly, yearlyRows, legend));
    const line = drawn.layer.find((l: { mark?: { type?: string } }) => l.mark?.type === 'line');
    // Cave Rock is the first series of this chart and the fourth item of the legend.
    expect(line.encoding.color.scale.domain).toEqual(['Cave Rock', 'Stateline', 'Tahoe City']);
    expect(line.encoding.color.scale.range).toEqual([theme.seriesColors[3], theme.seriesColors[0], theme.seriesColors[1]]);
  });

  test('draws no legend of its own', () => {
    const drawn = draw(measureChartSpec(yearly, yearlyRows, legend));
    const line = drawn.layer.find((l: { mark?: { type?: string } }) => l.mark?.type === 'line');
    expect(line.encoding.color.legend).toBeNull();
    const own = draw(measureChartSpec(yearly, yearlyRows));
    expect(own.layer.find((l: { mark?: { type?: string } }) => l.mark?.type === 'line').encoding.color.legend).not.toBeNull();
  });

  test('fades every series but the one in focus, and none when nothing is in focus', () => {
    const drawn = draw(measureChartSpec(yearly, yearlyRows, legend));
    expect(drawn.params).toEqual([{ name: FOCUS_PARAM, value: '' }]);
    const line = drawn.layer.find((l: { mark?: { type?: string } }) => l.mark?.type === 'line');
    expect(line.encoding.opacity.condition.test).toBe(`${FOCUS_PARAM} === '' || datum.s === ${FOCUS_PARAM}`);
    expect(line.encoding.opacity.condition.value).toBe(1);
    expect(line.encoding.opacity.value).toBeLessThan(0.3);
  });

  test('a chart of one series has nothing to fade', () => {
    const one: Measure = { title: 'NO2', layer: 46, x: 'Year', y: 'Value' };
    const drawn = draw(measureChartSpec(one, [{ Year: 2024, Value: 1 }, { Year: 2025, Value: 2 }]));
    expect(drawn.params).toBeUndefined();
  });
});

test.describe('Measures that share a card', () => {
  const m = (title: string, more: Partial<Measure> = {}): Measure => ({ title, layer: 1, x: 'Year', y: 'Value', ...more });

  test('a measure with a view joins the card of the measure with a view before it', () => {
    const cards = measureCards([
      m('Ozone by station', { view: 'Yearly', heading: 'Ozone (O3)' }),
      m('Daily ozone by station', { view: 'Daily' }),
      m('Emissions'),
    ]);
    expect(cards).toEqual([
      { first: 0, views: [0, 1] },
      { first: 2, views: [2] },
    ]);
  });

  test('a heading starts a new card, so two groups never share one', () => {
    const cards = measureCards([
      m('Ozone by station', { view: 'Yearly', heading: 'Ozone (O3)' }),
      m('Daily ozone by station', { view: 'Daily' }),
      m('Fine particulate matter by station', { view: 'Yearly', heading: 'PM2.5' }),
      m('Daily fine particulate matter by station', { view: 'Daily' }),
    ]);
    expect(cards.map((c) => c.views)).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });

  test('measures without a view each keep a card of their own', () => {
    expect(measureCards([m('A'), m('B', { view: 'Daily' }), m('C')]).map((c) => c.views)).toEqual([[0], [1], [2]]);
    expect(measureCards([])).toEqual([]);
  });
});

test.describe('Stations on the map under a page legend', () => {
  const site = (code: string, name: string): Site => ({
    key: `site-${code}`,
    name,
    code,
    first: '',
    last: '',
    span: '',
    status: null,
    active: true,
    lat: 39,
    lon: -120,
  });
  const layer = { layer: 16, name: 'name', code: 'id' } as SitesLayerConfig;
  const status = { Active: '#789440' };
  const onLegend = [site('STL', 'Stateline'), site('TC', 'Tahoe City')];
  const offLegend = site('XX', 'Elsewhere');

  test('a legend item has one color token, the one the charts read for its place', () => {
    expect(legendColor(0)).toBe('var(--color-background-dataviz-categorical-1)');
    expect(legendColor(7)).toBe('var(--color-background-dataviz-categorical-8)');
    // Past the eight colors the charts go round again, with another shape.
    expect(legendColor(8)).toBe(legendColor(0));
  });

  test('every legend item on the map gives its site a color, by the site code', () => {
    expect(legendSiteColors(legend)).toEqual({ STL: legendColor(0), TC: legendColor(1), SLT: legendColor(2) });
  });

  test('a map dot takes the color of its station, and a site off the legend keeps its status color', () => {
    const spec = sitesLayerSpec(layer, [...onLegend, offLegend], status, undefined, undefined, legendSiteColors(legend));
    expect(spec.features.map((feature) => spec.color(feature))).toEqual([legendColor(0), legendColor(1), '#789440']);
  });

  test('the map legend names only the statuses still drawn in a status color', () => {
    const own = legendSiteColors(legend);
    // Every dot is a station's own color: the site list beside the map names them, so the map has no legend.
    expect(sitesLayerSpec(layer, onLegend, status, undefined, undefined, own).legend).toEqual([]);
    expect(sitesLayerSpec(layer, [...onLegend, offLegend], status, undefined, undefined, own).legend).toEqual([
      { label: 'Active', color: '#789440', shape: 'point' },
    ]);
    // Without a page legend the map is as before.
    expect(sitesLayerSpec(layer, onLegend, status).legend).toEqual([{ label: 'Active', color: '#789440', shape: 'point' }]);
  });

  test("a row of the site list has its station's dot", () => {
    const rows = siteListItems([...onLegend, offLegend], status, undefined, legendSiteColors(legend));
    expect(Object.fromEntries(rows.map((row) => [row.name, row.color]))).toEqual({
      Stateline: legendColor(0),
      'Tahoe City': legendColor(1),
      Elsewhere: '#789440',
    });
  });
});
