import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './support/fixtures.ts';

// The home page: the project's name and the three views.
test.describe('home page', () => {
  test('names the project and opens each view', async ({ page }) => {
    await page.goto('/?v=home');
    await expect(page).toHaveTitle('Palimpsest: Old ink, older country');
    const home = page.getByTestId('home');
    await expect(
      home.getByRole('heading', { level: 1, name: 'Palimpsest: Old ink, older country' }),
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

    // Map View is the Interactive View with the journal slid away.
    await page.getByTestId('view-home').click();
    await page.getByTestId('home-map').click();
    await expect(page).toHaveURL(/[?&]v=interactive(&|$)/);
    await expect(page.getByTestId('map-canvas')).toBeVisible();
    await expect(page.getByTestId('diary')).toBeHidden();
    await expect(page.getByTestId('journal-toggle')).toHaveAttribute('aria-expanded', 'false');
    // With the journal away, the Home button in the map's top row leads back.
    await page.getByTestId('home-button').click();
    await expect(home).toBeVisible();
    await page.getByTestId('home-map').click();
    await page.getByTestId('journal-toggle').click();
    await expect(page.getByTestId('diary')).toBeVisible();

    await page.getByTestId('view-home').click();
    await page.getByTestId('home-interactive').click();
    await expect(page.getByTestId('diary')).toBeVisible();
    await expect(page.getByTestId('map-canvas')).toBeVisible();

    // The caret on the journal's edge slides it away, leaving the map, and brings it back.
    const toggle = page.getByTestId('journal-toggle');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('diary')).toBeHidden();
    await expect(page.getByTestId('map-canvas')).toBeVisible();
    await expect(page.getByTestId('view-map')).toHaveCount(0);
    await toggle.click();
    await expect(page.getByTestId('diary')).toBeVisible();
  });

  test('the map loads with the Layers panel closed, and remembers when it is opened', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('cleared')) {
        localStorage.removeItem('country-map:layers-panel');
        sessionStorage.setItem('cleared', '1');
      }
    });
    await page.goto('/?v=map');
    const toggle = page.getByRole('button', { name: /^Layers/ });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('layer-toggle-imagery')).toBeHidden();
    await toggle.click();
    await expect(page.getByTestId('layer-toggle-imagery')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: /^Layers/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  test('is where a first visit to / lands, and has no axe violations', async ({ page }) => {
    await page.addInitScript(() => localStorage.removeItem('country-map:start-view'));
    await page.goto('/');
    await expect(page.getByTestId('home')).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
