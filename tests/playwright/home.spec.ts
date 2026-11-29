import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './support/fixtures.ts';

// The home page: the project's name and the three views.
test.describe('home page', () => {
  test('names the project and opens each view', async ({ page }) => {
    await page.goto('/?v=home');
    await expect(page).toHaveTitle('Palimpsest: Old ink; Older country');
    const home = page.getByTestId('home');
    await expect(
      home.getByRole('heading', { level: 1, name: 'Palimpsest: Old ink; Older country' }),
    ).toBeVisible();
    await expect(home.getByRole('img')).toBeVisible();
    await expect(home.getByRole('button')).toHaveText([
      /Reader View/,
      /Map View/,
      /Interactive View/,
    ]);
    await expect(page.getByTestId('map-canvas')).toHaveCount(0);

    await home.getByTestId('home-reader').click();
    await expect(page).toHaveURL(/[?&]v=reader(&|$)/);
    await expect(page.getByTestId('diary')).toBeVisible();
    await expect(page.getByTestId('map-canvas')).toHaveCount(0);

    await page.getByTestId('view-home').click();
    await page.getByTestId('home-map').click();
    await expect(page).toHaveURL(/[?&]v=map(&|$)/);
    await expect(page.getByTestId('map-canvas')).toBeVisible();
    await expect(page.getByTestId('diary')).toHaveCount(0);

    await page.getByTestId('view-home').click();
    await page.getByTestId('home-interactive').click();
    await expect(page.getByTestId('diary')).toBeVisible();
    await expect(page.getByTestId('map-canvas')).toBeVisible();
  });

  test('is where a first visit to / lands, and has no axe violations', async ({ page }) => {
    await page.addInitScript(() => localStorage.removeItem('country-map:start-view'));
    await page.goto('/');
    await expect(page.getByTestId('home')).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
