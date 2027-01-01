// Criteria Pollutants: one legend of stations for every chart of the page, tied to the map.
// A station picked on the legend, on the map, or in the site list comes forward in every chart,
// and its profile lists its latest reading of each pollutant. Yearly and daily records of one
// pollutant share a card.
import type { Locator, Page } from '@playwright/test';

import { PANEL_TIMEOUT_MS, expect, seed, test } from './support';

test.use({ staff: false });

const { id, name, stations, pastStations, station, views } = seed.pollutants;

const legend = (page: Page): Locator => page.locator('app-page-legend');
const chip = (page: Page, label: string): Locator => legend(page).getByRole('button', { name: label, exact: true });
// By the card's own title, whole: "Particulate matter by station" is also the end of another card's title.
const card = (page: Page, title: string): Locator =>
  page.locator('app-chart-panel').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
const profile = (page: Page): Locator => page.locator('app-site-profile');
const heading = (page: Page, text: string): Locator => page.locator('.measures__heading', { hasText: text });

async function open(page: Page): Promise<void> {
  await page.goto(`/programs/${id}`);
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(page.locator('app-sites-panel')).toHaveAttribute('data-state', 'ready', { timeout: PANEL_TIMEOUT_MS });
  await expect(card(page, 'Ozone by station')).toHaveAttribute('data-state', 'ready', { timeout: PANEL_TIMEOUT_MS });
}

test.describe('The station legend of Criteria Pollutants', () => {
  test.beforeEach(() => test.setTimeout(PANEL_TIMEOUT_MS * 2));

  test('names every station once, above the charts, and the charts draw no legend of their own', async ({ page }) => {
    await open(page);
    await expect(legend(page).getByRole('list', { name: 'Stations', exact: true }).getByRole('button')).toHaveText([...stations]);
    await expect(legend(page).getByRole('list', { name: 'Past stations' }).getByRole('button')).toHaveCount(pastStations);
    await expect(legend(page).getByRole('button', { pressed: true })).toHaveCount(0);
    // The legend under each chart is gone: the page legend names the lines.
    await expect(card(page, 'Ozone by station').locator('.role-legend')).toHaveCount(0);
  });

  test('a station has one color on the legend, in the site list, and on the map', async ({ page }) => {
    await open(page);
    const colors = await page.evaluate(() => {
      // Resolves a color, token or not, to what the browser draws.
      const drawn = (value: string): string => {
        const probe = document.createElement('span');
        probe.style.color = value;
        document.body.append(probe);
        const color = getComputedStyle(probe).color;
        probe.remove();
        return color;
      };
      const chips = [...document.querySelectorAll('app-page-legend ul[aria-label="Stations"] .plegend__item')];
      return {
        legend: Object.fromEntries(chips.map((chip) => [chip.textContent!.trim(), getComputedStyle(chip.querySelector('path')!).fill])),
        list: Object.fromEntries(
          [...document.querySelectorAll('.site-list__row')].map((row) => [
            row.querySelector('.site-list__name')?.textContent?.trim() ?? '',
            drawn(getComputedStyle(row.querySelector('.site-list__dot')!).getPropertyValue('--site-dot')),
          ]),
        ),
        map: [...document.querySelectorAll('.sites-map path.leaflet-interactive')].map((dot) => drawn(dot.getAttribute('fill') ?? '')),
      };
    });
    expect(Object.keys(colors.legend)).toEqual([...stations]);
    // Six stations, six colors.
    expect(new Set(Object.values(colors.legend)).size).toBe(stations.length);
    expect(colors.list).toEqual(colors.legend);
    expect([...colors.map].sort()).toEqual(Object.values(colors.legend).sort());
    // The dots are no longer the color of a status, so the map has no status legend to read them by.
    await expect(page.locator('.sites-map__legend')).toHaveCount(0);
  });

  test('a pollutant has one card, with its yearly and daily records behind a toggle', async ({ page }) => {
    await open(page);
    for (const [title, choices] of Object.entries(views)) {
      await expect(card(page, title).locator('.panel__views').getByRole('radio')).toHaveText(choices);
    }
    const ozone = card(page, 'Ozone by station');
    await expect(ozone.getByRole('img', { name: 'Ozone by station, chart' })).toBeVisible();
    await ozone.locator('.panel__views').getByRole('radio', { name: 'Daily' }).click();
    await expect(ozone).toHaveAttribute('data-state', 'ready', { timeout: PANEL_TIMEOUT_MS });
    // The card keeps its title; the chart and its sentence are the daily record's.
    await expect(ozone.getByRole('heading', { name: 'Ozone by station' })).toBeVisible();
    await expect(ozone.getByRole('img', { name: 'Daily ozone by station, chart' })).toBeVisible();
    // Going back does not ask the service again: the yearly chart is there at once.
    await ozone.locator('.panel__views').getByRole('radio', { name: 'Yearly' }).click();
    await expect(ozone.getByRole('img', { name: 'Ozone by station, chart' })).toBeVisible();
  });

  test('a station picked on the legend comes forward in the charts and on the map, and the page stays put', async ({
    page,
  }) => {
    await open(page);
    await heading(page, 'Ozone (O3)').scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => window.scrollY);

    await chip(page, station.name).click();
    await expect(chip(page, station.name)).toHaveAttribute('aria-pressed', 'true');
    await expect(legend(page)).toContainText(`${station.name} is highlighted in every chart.`);
    // Its line keeps its strength; the others fade. Faded, not removed.
    const lines = card(page, 'Ozone by station').locator('.mark-line path');
    await expect(lines.and(page.locator('[opacity="1"]'))).toHaveCount(1);
    expect(await lines.count()).toBeGreaterThan(1);
    // A chart by station without that station says so; a chart that is not by station says nothing.
    await expect(card(page, station.missingFrom).locator('.panel__note')).toHaveText(
      `${station.name} has no record in this chart.`,
    );
    await expect(card(page, 'Nitrogen oxide emissions').locator('.panel__note')).toHaveCount(0);
    // The map selects it and its profile opens, with no jump back up the page to the map.
    await expect(profile(page).getByRole('heading', { name: station.name })).toBeVisible();
    await expect(profile(page).getByRole('region', { name: 'Latest yearly readings' })).toBeVisible();
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(120);

    // A second pick lets go: every line is back and the profile closes.
    await chip(page, station.name).click();
    await expect(legend(page).getByRole('button', { pressed: true })).toHaveCount(0);
    await expect(lines.and(page.locator('[opacity="0.14"]'))).toHaveCount(0);
    await expect(profile(page).locator('.profile__readings')).toHaveCount(0);
  });

  test('a station opened from the site list comes into focus on the legend, and closing it lets go', async ({
    page,
  }) => {
    await open(page);
    await page.locator('.site-list__row', { hasText: station.name }).click();
    await expect(chip(page, station.name)).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: /Back to List/i }).click();
    await expect(legend(page).getByRole('button', { pressed: true })).toHaveCount(0);
  });

  test("a station's profile lists its latest reading of each pollutant, and each jumps to its charts", async ({
    page,
  }) => {
    await open(page);
    await page.locator('.site-list__row', { hasText: station.name }).click();
    const readings = profile(page).locator('.profile__reading');
    // A pattern is matched against the text as the template holds it, spaces and all.
    await expect(readings.locator('.profile__jump')).toHaveText(
      station.readings.map((label) => new RegExp(`^\\s*${label.replace('.', '\\.')}: go to its charts\\s*$`)),
    );
    // A value, its unit, and its year; then where it stands against the standard, in words.
    await expect(readings.first().locator('.profile__reading-value')).toHaveText(/^\s*\d+(\.\d+)? ppb in \d{4}\s*$/);
    await expect(readings.first().locator('.profile__reading-against')).toHaveText(/^\s*(Above|Below|At) the standard of 80 ppb\s*$/);

    await readings.first().locator('.profile__jump').click();
    await expect(heading(page, 'Ozone (O3)')).toBeInViewport();
    await expect(heading(page, 'Ozone (O3)')).toBeFocused();
    // Still the station in focus, down among the charts.
    await expect(chip(page, station.name)).toHaveAttribute('aria-pressed', 'true');
  });

  test('a past station, which the map does not draw, still comes forward in the charts', async ({ page }) => {
    await open(page);
    await chip(page, 'Cave Rock').click();
    await expect(chip(page, 'Cave Rock')).toHaveAttribute('aria-pressed', 'true');
    await expect(profile(page).locator('.profile__readings')).toHaveCount(0);
    await expect(card(page, 'Ozone by station').locator('.mark-line path').and(page.locator('[opacity="1"]'))).toHaveCount(1);
    await legend(page).getByRole('button', { name: 'Show all stations' }).click();
    await expect(legend(page).getByRole('button', { pressed: true })).toHaveCount(0);
  });
});
