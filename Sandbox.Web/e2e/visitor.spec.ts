// What a visitor sees: staff mode off. No control that writes to the database, no layout
// column or filter, no connection footer; a page title that names the program; and a skip
// link that moves focus past the header and nav.
import { expect, seed, test } from './support';

test.use({ staff: false });

test.describe('A visitor', () => {
  test('sees no staff controls on a program page, and the title names the program', async ({ page }) => {
    await page.goto(`/programs/${seed.ozone.id}`);
    await expect(page.getByRole('heading', { level: 1, name: seed.ozone.name })).toBeVisible();
    await expect(page).toHaveTitle(new RegExp(`^${seed.ozone.name.replace(/[()]/g, '\$&')} \| Monitoring Dashboard`));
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

  test('turns staff mode on with ?staff=1 and keeps it', async ({ page }) => {
    await page.goto(`/programs/${seed.ozone.id}?staff=1`);
    await expect(page.locator('app-layout-control')).toHaveCount(1);
    await page.goto(`/programs/${seed.ozone.id}`);
    await expect(page.locator('app-layout-control')).toHaveCount(1);
    await page.goto(`/programs/${seed.ozone.id}?staff=0`);
    await expect(page.locator('app-layout-control')).toHaveCount(0);
  });
});
