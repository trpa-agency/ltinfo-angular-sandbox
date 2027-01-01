// What a visitor sees: staff mode off. No control that writes to the database, no layout
// column or filter, no connection footer; a page title that names the program; and a skip
// link that moves focus past the header and nav.
import { PANEL_TIMEOUT_MS, expect, seed, test } from './support';

test.use({ staff: false });

test.describe('A visitor', () => {
  test('sees no staff controls on a program page, and the title names the program', async ({ page }) => {
    await page.goto(`/programs/${seed.pollutants.id}`);
    await expect(page.getByRole('heading', { level: 1, name: seed.pollutants.name })).toBeVisible();
    await expect(page).toHaveTitle(new RegExp(`^${seed.pollutants.name.replace(/[()]/g, '\$&')} \| Monitoring Dashboard`));
    await expect(page.locator('app-layout-control')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Save layout|Mark as featured|Remove from featured/ })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Program Settings' })).toHaveCount(0);
    await expect(page.locator('.app-footer')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'All Programs' }).first()).toBeVisible();
  });

  test("sees the program's pages on the other LT Info dashboards", async ({ page }) => {
    await page.goto(`/programs/${seed.lakeConditions.id}`);
    // One line of links in the header, under the name: the way to the status is at the top.
    const links = page.locator('app-program-header app-header-links');
    await expect(links.getByRole('list', { name: 'On other dashboards' })).toBeVisible();
    const link = links.getByRole('link', { name: `Climate Resilience Dashboard: ${seed.lakeConditions.climatePage}` });
    await expect(link).toHaveAttribute('href', 'https://climate.laketahoeinfo.org/lake-conditions');
    await expect(link).toHaveAttribute('target', '_blank');
  });

  test('opens a long list of links to the other dashboards from one row in the header', async ({ page }) => {
    // Criteria Pollutants has a link for each threshold indicator it took in. Stacked, they
    // pushed the tiles and the first chart down the page, so they fold into one row.
    await page.goto(`/programs/${seed.pollutants.id}`);
    const links = page.locator('app-program-header app-header-links');
    await expect(links).toHaveAttribute('data-folded', '');
    const row = links.locator('summary');
    await expect(row).toHaveText(/^On other dashboards \(\d+\)$/);
    const list = links.getByRole('list', { name: 'On other dashboards' });
    await expect(list).toBeHidden();
    // The row is tall enough to hit with a finger, and opens from the keyboard.
    expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await row.focus();
    await page.keyboard.press('Enter');
    await expect(list).toBeVisible();
    const count = Number((await row.innerText()).match(/\((\d+)\)/)![1]);
    expect(count).toBeGreaterThanOrEqual(3);
    await expect(list.getByRole('link')).toHaveCount(count);
    await expect(list.getByRole('link').first()).toHaveAttribute('target', '_blank');
  });

  test('sees lake level and lake surface temperature together on the Lake Conditions page', async ({ page }) => {
    const { id, name, charts } = seed.lakeConditions;
    await page.goto(`/programs/${id}`);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    const panels = page.locator('app-chart-panel');
    await expect(panels).toHaveCount(charts.length);
    for (const [i, title] of charts.entries()) {
      await expect(panels.nth(i).getByRole('img', { name: `${title}, chart` })).toBeVisible();
      await expect(panels.nth(i)).toHaveAttribute('data-state', 'ready');
    }
    const link = page
      .locator('app-program-header app-header-links')
      .getByRole('link', { name: `Climate Resilience Dashboard: ${seed.lakeConditions.climatePage}` });
    await expect(link).toHaveAttribute('href', 'https://climate.laketahoeinfo.org/lake-conditions');
    // The lake level chart adds live readings from the USGS gauge to its file. It is "ready"
    // above whether or not the gauge answers: without it the chart shows the file alone, and
    // says so with a console warning, not an error. Its source line names the gauge either way.
    const source = panels.nth(0).getByRole('link', { name: /Geological Survey gauge/ });
    await expect(source).toHaveAttribute('href', seed.lakeConditions.levelSource);
  });

  test('sees Lake Tahoe Currents in a frame on the Lake Conditions page, with a link that opens it alone', async ({ page }) => {
    const { id, embed } = seed.lakeConditions;
    await page.goto(`/programs/${id}`);
    const band = page.locator('app-band[data-section="embeds"]');
    await expect(band.getByRole('heading', { level: 2, name: 'Interactive Views' })).toBeVisible();
    // The frame is checked by its settings, not its content: the page it shows is on another host.
    const frame = band.locator('iframe');
    await expect(frame).toHaveCount(1);
    await expect(frame).toHaveAttribute('src', embed.src);
    await expect(frame).toHaveAttribute('title', embed.title);
    await expect(frame).toHaveAttribute('sandbox', /allow-scripts/);
    const open = band.getByRole('link', { name: `Open ${embed.title} in a new tab` });
    await expect(open).toHaveAttribute('href', embed.open);
    await expect(open).toHaveAttribute('target', '_blank');
  });

  test('is taken from the old Lake Level and Lake Surface Temperature addresses to Lake Conditions', async ({ page }) => {
    const { id, name, oldIds } = seed.lakeConditions;
    for (const old of oldIds) {
      await page.goto(`/programs/${old}`);
      await expect(page).toHaveURL(new RegExp(`/programs/${id}$`));
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    }
  });

  test('sees the six pollutants on the Criteria Pollutants page, grouped under a heading each', async ({ page }) => {
    // Seven chart cards read from the live map service, the daily views a few thousand rows each.
    test.setTimeout(PANEL_TIMEOUT_MS * 2);
    const { id, name, headings, chartPanels, dailyChoices, leadChart, headlineLabel } = seed.pollutants;
    await page.goto(`/programs/${id}`);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    await expect(page.locator('.measures__heading')).toHaveText(headings);
    const panels = page.locator('app-chart-panel');
    await expect(panels).toHaveCount(chartPanels);
    for (const panel of await panels.all()) {
      await expect(panel).toHaveAttribute('data-state', 'ready', { timeout: PANEL_TIMEOUT_MS });
    }
    // The first chart has a single latest value, so the header leads with it as the headline.
    await expect(panels.first().getByRole('img', { name: `${leadChart}, chart` })).toBeVisible();
    const headline = page.locator('app-program-header [data-tile="headline"]');
    await expect(headline.locator('.esa-stat__label')).toHaveText(headlineLabel);
    await expect(headline.locator('.esa-stat__value')).toHaveText(/^\d+(\.\d+)?$/);
    // The source table files one daily statistic under several spellings and unit labels. The
    // page reads them as one (the merge setting), so the reader chooses between plain names.
    for (const [title, choices] of Object.entries(dailyChoices)) {
      // By the card's whole title: one pollutant's title is the end of another's.
      const panel = panels.filter({ has: page.getByRole('heading', { name: title, exact: true }) });
      // The daily record is the second view of the pollutant's card.
      await panel.locator('.panel__views').getByRole('radio', { name: 'Daily' }).click();
      await expect(panel).toHaveAttribute('data-state', 'ready', { timeout: PANEL_TIMEOUT_MS });
      await expect(panel.locator('.panel__sub')).toContainText(/daily/i);
      const pick = panel.locator('esa-select.panel__pick');
      await expect(pick).toHaveCount(1);
      expect(
        await pick.evaluate((select) =>
          (select as unknown as { options: (string | { label: string })[] }).options.map((option) =>
            typeof option === 'string' ? option : option.label,
          ),
        ),
        title,
      ).toEqual(choices);
    }
  });

  test('is taken from the six old pollutant addresses to Criteria Pollutants', async ({ page }) => {
    const { id, name, oldIds } = seed.pollutants;
    for (const old of oldIds) {
      await page.goto(`/programs/${old}`);
      await expect(page).toHaveURL(new RegExp(`/programs/${id}$`));
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    }
  });

  test('sees no layout column or filter in the All Programs list', async ({ page }) => {
    await page.goto('/#all-programs');
    // Unfiltered, the list shows its first rows and a button for the rest.
    await page.getByRole('button', { name: /^Show all \d+ programs$/ }).click();
    await expect(page.locator('table.programs-table tbody tr')).toHaveCount(seed.programs);
    await expect(page.locator('table.programs-table thead th')).toHaveText(['Program', 'Category', 'Partners', 'Featured']);
    await expect(page.getByLabel('Layout')).toHaveCount(0);
  });

  test('can skip past the header and nav with the keyboard', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main')).toBeFocused();
  });

  test('sees the Lake Tahoe Info header: the logo, the site name, and the menu of LT Info sites', async ({ page }) => {
    const { home, siteName, sites } = seed.shell;
    await page.goto(`/programs/${seed.pollutants.id}`);
    const bar = page.locator('.app-bar');
    // The photo is decoration; the logo is the way to the LT Info home page.
    await expect(bar.locator('img.app-bar__photo')).toHaveAttribute('alt', '');
    await expect(bar.locator('img.app-bar__photo')).toHaveJSProperty('complete', true);
    await expect(bar.getByRole('link', { name: 'Lake Tahoe Info', exact: true })).toHaveAttribute('href', home);
    await expect(bar.getByRole('link', { name: siteName, exact: true })).toHaveAttribute('href', /\/$/);

    // The menu is closed until asked, lists the sites in the live header's order, and marks this one.
    const menu = bar.getByRole('navigation', { name: 'Lake Tahoe Info sites' });
    await expect(menu).toBeHidden();
    const toggle = bar.locator('summary[aria-label="Lake Tahoe Info sites"]');
    await toggle.click();
    await expect(menu).toBeVisible();
    await expect(menu.getByRole('link')).toHaveText(sites);
    await expect(menu.locator('a[aria-current]')).toHaveText(siteName);
    await expect(menu.getByRole('link', { name: 'Threshold Dashboard' })).toHaveAttribute('href', 'https://thresholds.laketahoeinfo.org/');

    // Escape closes it and gives focus back to its button; so does a click on the page.
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(toggle).toBeFocused();
    await toggle.click();
    await expect(menu).toBeVisible();
    // The left margin, clear of the open menu, which hangs over the page title.
    await page.mouse.click(4, 600);
    await expect(menu).toBeHidden();
  });

  test('keeps the navy nav row at the top while the header scrolls away, and ends on the navy footer', async ({ page }) => {
    const { navy, live } = seed.shell;
    await page.goto('/');
    const nav = page.locator('.app-nav');
    await expect(nav).toHaveCSS('background-color', navy);
    // At the top of the page the nav row sits under the photo band.
    expect((await nav.boundingBox())!.y).toBeGreaterThan(0);
    // Scrolled to the end again at each reading: the page grows as its programs arrive, and one
    // scroll made before then ends a few pixels short of where the nav row sticks.
    await expect
      .poll(async () => {
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        return (await nav.boundingBox())!.y;
      })
      .toBe(0);
    await expect(page.locator('.app-bar')).not.toBeInViewport();

    // The footer is for everyone; the staff connection line above it is not (first test).
    const footer = page.locator('.site-footer');
    await expect(footer).toBeInViewport();
    await expect(footer).toHaveCSS('background-color', navy);
    await expect(footer).toContainText('A practice copy of the Lake Tahoe Info Monitoring Dashboard');
    await expect(footer.getByRole('link', { name: 'monitoring.laketahoeinfo.org' })).toHaveAttribute('href', live);
    await expect(footer.getByRole('link', { name: 'Tahoe Regional Planning Agency' })).toHaveAttribute('href', 'https://trpa.gov');
  });

  test('fits the header on a phone: no sideways scroll, and the sites menu inside the screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const bar = page.locator('.app-bar');
    await expect(bar.getByRole('link', { name: 'Lake Tahoe Info', exact: true })).toBeVisible();
    await bar.locator('summary[aria-label="Lake Tahoe Info sites"]').click();
    const menu = (await bar.getByRole('navigation', { name: 'Lake Tahoe Info sites' }).boundingBox())!;
    expect(menu.x).toBeGreaterThanOrEqual(0);
    expect(menu.x + menu.width).toBeLessThanOrEqual(390);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test('turns staff mode on with ?staff=1 and keeps it', async ({ page }) => {
    await page.goto(`/programs/${seed.pollutants.id}?staff=1`);
    await expect(page.locator('app-layout-control')).toHaveCount(1);
    await page.goto(`/programs/${seed.pollutants.id}`);
    await expect(page.locator('app-layout-control')).toHaveCount(1);
    await page.goto(`/programs/${seed.pollutants.id}?staff=0`);
    await expect(page.locator('app-layout-control')).toHaveCount(0);
  });
});
