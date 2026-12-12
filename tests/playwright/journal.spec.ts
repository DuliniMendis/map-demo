import { expect, test } from './support/fixtures.ts';
import { getCamera, waitForMapIdle, SLOW } from './support/map.ts';

// WS10: the diary (docs/workstreams/WS10-journal-diary.md §7).
const ENTRY = 'thomas-1839-01-24';
const YARRA_CAMP = { lng: 144.9745, lat: -37.8245 };

test.describe('journal diary', () => {
  test.beforeEach(async ({ context }) => {
    // The manuscript page comes live from the State Library's IIIF server; stand in a local image.
    await context.route('https://files-collection.sl.nsw.gov.au/**', (route) =>
      route.fulfill({ path: 'tests/fixtures/tiles/fallback/imagery-256.png' }),
    );
    await context.route('https://rosetta.slv.vic.gov.au/**', (route) =>
      route.fulfill({ path: 'tests/fixtures/tiles/fallback/imagery-256.png' }),
    );
  });

  test('select an entry: text and notes show, the map flies there, the page image loads', async ({
    page,
  }) => {
    await page.goto('/');
    await waitForMapIdle(page);
    await page.getByTestId('view-interactive').click();
    await expect(page.getByTestId('diary-notice')).toBeVisible();
    await page.getByTestId('diary-accept').click();

    // The shelf lists the journals; opening one shows its first entry.
    const shelf = page.getByTestId('journal-shelf');
    await expect(shelf.locator('.shelf-book')).toHaveCount(5);
    await expect(shelf).toContainText('8 entries');
    await shelf.getByTestId('journal-open-thomas-1839').click();

    // The introduction comes first: who the author was and what the journal is.
    const intro = page.getByTestId('journal-intro');
    await expect(intro.getByRole('heading', { name: 'William Thomas' })).toBeVisible();
    await expect(intro).toContainText('1793–1867');
    await expect(intro).toContainText('The Port Phillip Aboriginal Protectorate had been set up');
    await expect(intro).toContainText('In Thomas’s own hand');
    await expect(page).not.toHaveURL(/[?&]j=/);
    await page.getByTestId('intro-start').click();
    await expect(page.getByTestId('diary-page').getByRole('heading', { level: 3 })).toHaveText(
      'Friday 4 January 1839',
    );

    await page.getByTestId('diary-contents-toggle').click();
    await page.getByTestId('diary-search').fill('Wonguim');
    await expect(page.getByTestId('diary-entry-thomas-1839-01-14')).toBeVisible();
    await expect(page.getByTestId(`diary-entry-${ENTRY}`)).toHaveCount(0);
    await page.getByTestId('diary-search').fill('');
    await page.getByTestId(`diary-entry-${ENTRY}`).click();

    await expect(page).toHaveURL(new RegExp(`[?&]j=${ENTRY}(&|$)`));
    const diary = page.getByTestId('diary-page');
    await expect(diary.getByRole('heading', { level: 3 })).toHaveText('Thursday 24 January 1839');
    await expect(diary.getByTestId('diary-status')).toContainText('Draft');
    await expect(diary.getByTestId('diary-country')).toContainText('Wurundjeri Woi-wurrung');

    // Tagged entries sit behind a click-through.
    await expect(diary.getByTestId('diary-text')).toHaveCount(0);
    await diary.getByTestId('diary-sensitive').getByRole('button').click();
    await expect(diary.getByTestId('diary-text')).toContainText('holding up a 4 lb loaf');
    await expect(diary.getByTestId('diary-margin-note')).toContainText('My first breakfast Party');
    await expect(diary.getByTestId('diary-footnote')).toContainText('perforated');

    await expect
      .poll(async () => (await getCamera(page)).zoom, { timeout: 30_000 * SLOW })
      .toBeGreaterThan(12);
    await waitForMapIdle(page);
    const camera = await getCamera(page);
    expect(camera.lng).toBeCloseTo(YARRA_CAMP.lng, 2);
    expect(camera.lat).toBeCloseTo(YARRA_CAMP.lat, 2);
    await expect(page.getByTestId('journal-pin-yarra-camp-1839')).toHaveAttribute(
      'data-target',
      'true',
    );

    // The original page is previewed as a small image; opening it shows the page itself.
    await expect(diary.getByTestId('page-thumb-11')).toBeVisible();
    await diary.getByTestId('view-page-11').click();
    await expect(diary.getByTestId('page-thumb-11')).toHaveCount(0);
    const image = diary.getByTestId('page-image');
    await expect(image).toBeVisible();
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
  });

  test('Later turns the page and the entry can be read aloud', async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem('country-map:journal-notice-accepted', '1'),
    );
    await page.goto('/?j=thomas-1839-01-04');
    const diary = page.getByTestId('diary-page');
    await expect(diary.getByRole('heading', { level: 3 })).toHaveText('Friday 4 January 1839');

    await page.getByTestId('diary-next').click();
    await expect(page.locator('.book__leaf')).toBeVisible();
    await expect(diary.getByRole('heading', { level: 3 })).toHaveText('Sunday 13 January 1839');
    await expect(page.locator('.book__leaf')).toHaveCount(0);
    await expect(page).toHaveURL(/[?&]j=thomas-1839-01-13(&|$)/);

    const read = diary.getByTestId('diary-read-aloud');
    await read.click();
    await expect(read).toContainText('Pause');
    await page.getByTestId('diary-prev').click();
    await expect(diary.getByRole('heading', { level: 3 })).toHaveText('Friday 4 January 1839');
    await expect(diary.getByTestId('diary-read-aloud')).toContainText('Read aloud');
  });

  test('an entry with a little story has an animated illustration that can be paused', async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem('country-map:journal-notice-accepted', '1'),
    );
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/?j=thomas-1839-01-14');
    const diary = page.getByTestId('diary-page');
    await expect(diary.getByTestId('diary-scene').first()).toBeAttached();
    const running = (selector: string) =>
      diary
        .locator(selector)
        .first()
        .evaluate((el) => el.getAnimations().every((a) => a.playState === 'running'));
    expect(await running('.scene-sun')).toBe(true);
    const toggle = diary.getByTestId('diary-scene-toggle');
    await expect(toggle).toHaveAccessibleName('Pause the animation');
    await toggle.click();
    await expect(toggle).toHaveAccessibleName('Play the animation');
    await expect(diary.locator('.diary-figure figcaption')).toHaveText(
      'AI-generated illustration of the entry.',
    );
    expect(await running('.scene-sun')).toBe(false);

    // A ship in a gale: she rocks on the swell, and stops with the same button.
    await page.goto('/?j=gellibrand-1836-01-17');
    await expect(diary.getByRole('heading', { level: 3 })).toHaveText('Sunday 17 January 1836');
    expect(await running('.scene-ship')).toBe(true);
    await toggle.click();
    expect(await running('.scene-ship')).toBe(false);

    // No story to act out: the picture stays still.
    await page.goto('/?j=thomas-1839-01-04');
    await expect(diary.getByRole('heading', { level: 3 })).toHaveText('Friday 4 January 1839');
    await expect(diary.getByTestId('diary-scene')).toHaveCount(0);
  });

  test(`deep link ?j=${ENTRY} restores the entry and the camera`, async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem('country-map:journal-notice-accepted', '1'),
    );
    await page.goto(`/?j=${ENTRY}`);
    await expect(page.getByTestId('diary-page').getByRole('heading', { level: 3 })).toHaveText(
      'Thursday 24 January 1839',
    );
    await expect
      .poll(async () => (await getCamera(page)).zoom, { timeout: 30_000 * SLOW })
      .toBeGreaterThan(12);
    const camera = await getCamera(page);
    expect(camera.lng).toBeCloseTo(YARRA_CAMP.lng, 2);
    await expect(page).toHaveURL(new RegExp(`[?&]j=${ENTRY}(&|$)`));
  });

  test('the letterbook opens from the shelf; letters show who they are to', async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem('country-map:journal-notice-accepted', '1'),
    );
    await page.goto('/?v=interactive');
    const open = page.getByTestId('journal-open-thomas-letters-1839');
    await expect(page.locator('.shelf-book').filter({ has: open })).toContainText('5 letters');
    await open.click();
    await expect(page.getByTestId('journal-intro')).toContainText(
      'A letterbook is the writer’s own record',
    );
    await page.getByTestId('intro-start').click();

    const diary = page.getByTestId('diary-page');
    await expect(diary.getByRole('heading', { level: 3 })).toHaveText('Sunday 8 September 1839');
    await expect(diary.getByTestId('diary-addressee')).toHaveText(
      'Letter to G. A. Robinson, Chief Protector',
    );
    await expect(diary.getByTestId('diary-text')).toContainText(
      'the Native Encampment by the Yarra',
    );
    await expect(page.getByTestId('diary-contents-toggle')).toContainText('Letter 1 of 5');
    await expect(page).toHaveURL(/[?&]j=thomas-letter-1839-09-08(&|$)/);

    // The second letter of the same day runs over the page break and has its own link.
    await page.getByTestId('diary-next').click();
    await expect(page).toHaveURL(/[?&]j=thomas-letter-1839-09-08-2(&|$)/);
    await expect(diary.getByTestId('diary-text')).toContainText('39 Bks of great importance');
    await expect(diary.getByTestId('diary-text')).toContainText('I will recopy');

    // The third names Arthurs Seat as well as the Yarra.
    await page.getByTestId('diary-next').click();
    await expect(diary.getByTestId('place-chip-arthurs-seat-1839')).toBeVisible();
    await expect(page.getByTestId('journal-pin-yarra-banks-1839')).toHaveAttribute(
      'data-target',
      'true',
    );
  });

  test('a dated catalogue link opens the letter and the reading notice can be revisited', async ({
    page,
  }) => {
    await page.goto('/?v=reader');
    await page.getByTestId('diary-accept').click();
    const letter = page.getByTestId('journal-open-macarthur-letters');
    const card = page.locator('.shelf-book').filter({ has: letter });
    await expect(card.getByText('1 of 625 pages transcribed')).toBeHidden();
    await card.getByText('Source details').click();
    await expect(card.getByText('1 of 625 pages transcribed')).toBeVisible();
    await expect(letter).toHaveText('Read the letter of 7 March 1791 →');
    await letter.click();
    await expect(page).toHaveURL(/[?&]j=macarthur-letter-1791-03-07/);

    const notice = page.getByText('Before you read', { exact: true });
    await notice.click();
    await expect(page.getByText(/machine-assisted draft/)).toBeVisible();
    await notice.click();
    await expect(page.getByText(/machine-assisted draft/)).toBeHidden();
    await expect(page.getByRole('heading', { name: /7 March 1791/ })).toBeVisible();
  });

  test('the shelf filters by author', async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem('country-map:journal-notice-accepted', '1'),
    );
    await page.goto('/?v=reader');
    const shelf = page.getByTestId('journal-shelf');
    const books = shelf.locator('.shelf-book');
    await expect(books).toHaveCount(5);
    await expect(page.getByTestId('shelf-author-thomas')).toHaveText('William Thomas 2');
    await expect(page.getByTestId('shelf-author-mccrae')).toHaveText('Georgiana McCrae 1');

    await page.getByTestId('shelf-author-mccrae').click();
    await expect(books).toHaveCount(1);
    await expect(books).toContainText('Our Voyage 1840');
    await expect(page.getByTestId('shelf-author-mccrae')).toHaveAttribute('aria-pressed', 'true');

    await page.getByTestId('shelf-author-thomas').click();
    await expect(books).toHaveCount(2);
    await page.getByTestId('shelf-author-all').click();
    await expect(books).toHaveCount(5);
    // There is no journals-or-letters filter.
    await expect(shelf.getByRole('group', { name: 'Type' })).toHaveCount(0);
  });

  test('a journal from another library opens with its own page image and credit', async ({
    page,
    context,
  }) => {
    await context.route('https://rosetta.slv.vic.gov.au/**', (route) =>
      route.fulfill({ path: 'tests/fixtures/tiles/fallback/imagery-256.png' }),
    );
    await page.addInitScript(() =>
      localStorage.setItem('country-map:journal-notice-accepted', '1'),
    );
    await page.goto('/?v=reader&j=mccrae-1841-03-10');
    const diary = page.getByTestId('diary-page');
    await expect(diary.getByRole('heading', { level: 3 })).toHaveText(
      'Wednesday 10 March – Saturday 20 March 1841',
    );
    await expect(diary.getByTestId('diary-text')).toContainText('Called at Jolimont');

    // Reading view runs each paragraph on; the manuscript's line breaks are a click away.
    const text = diary.getByTestId('diary-text');
    await expect(text).toContainText(
      'took up our abode in "Argyle" — & went to the Union Bank to verify my signature',
    );
    await page.getByTestId('diary-lines-toggle').click();
    await expect(text).toHaveAttribute('data-lines', 'manuscript');
    await expect(text).toContainText('& went to the\nUnion Bank', { useInnerText: true });
    await expect(diary.getByTestId('page-image')).toHaveAttribute(
      'src',
      /rosetta\.slv\.vic\.gov\.au/,
    );
    await expect(diary).toContainText('State Library Victoria');

    // Closed, the page is previewed with the library's small thumbnail, not its multi-megabyte file.
    await diary.getByTestId('view-page-72').click();
    await expect(diary.getByTestId('page-thumb-72')).toHaveAttribute('src', /dps_func=thumbnail/);
    await expect(page.getByTestId('diary-contents-toggle')).toContainText('Entry 1 of 3');
  });

  test('Interactive View: the shelf filter also filters the pins on the map', async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem('country-map:journal-notice-accepted', '1'),
    );
    await page.goto('/?v=interactive');
    await waitForMapIdle(page);
    await expect(page.getByTestId('journal-pin-yarra-camp-1839')).toHaveCount(1);
    await expect(page.getByTestId('journal-pin-jolimont-1841')).toHaveCount(1);

    await page.getByTestId('shelf-author-mccrae').click();
    await expect(page.getByTestId('journal-pin-yarra-camp-1839')).toHaveCount(0);
    await expect(page.getByTestId('journal-pin-jolimont-1841')).toHaveCount(1);
    await page.getByTestId('shelf-author-all').click();

    // The same author choice is on the map's Layers panel and stays in step with the shelf.
    const author = page.getByTestId('layer-journal-author');
    await expect(author).toHaveValue('all');
    await author.selectOption('thomas');
    await expect(page.getByTestId('shelf-author-thomas')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('journal-pin-sydney-cove-1791')).toHaveCount(0);

    // Pins carry their author's colour and portrait.
    const pin = page.getByTestId('journal-pin-yarra-camp-1839');
    await expect(pin).toHaveAttribute('data-writer', 'thomas');
    await expect(pin.locator('img')).toHaveAttribute('src', /images\/authors\/thomas\.webp$/);
    await expect(pin.getByRole('button')).toHaveAccessibleName(/By William Thomas\.$/);
    await expect(page.getByTestId('shelf-author-thomas').locator('img')).toBeVisible();

    await page.getByTestId('shelf-author-all').click();
    await expect(author).toHaveValue('all');
    await expect(page.getByTestId('journal-pin-sydney-cove-1791')).toHaveCount(1);

    // Opening a journal the filter hides still shows that journal's pins.
    await page.getByTestId('journal-open-thomas-1839').click();
    await page.getByTestId('intro-start').click();
    await expect(page.getByTestId('journal-pin-yarra-camp-1839')).toHaveCount(1);
  });

  test('About returns to the introduction, which then offers to continue', async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem('country-map:journal-notice-accepted', '1'),
    );
    await page.goto('/?v=reader&j=mccrae-1841-04-06');
    await page.getByTestId('diary-about').click();
    const intro = page.getByTestId('journal-intro');
    await expect(intro.getByRole('heading', { name: 'Georgiana McCrae' })).toBeVisible();
    await expect(intro.getByRole('img')).toHaveAttribute('src', /authors\/mccrae\.webp$/);
    await expect(intro).toContainText('a fair copy she made in the 1880s');
    await expect(page.getByTestId('intro-start')).toContainText('Continue at 6–9 Apr 1841');
    await page.getByTestId('intro-start').click();
    await expect(page).toHaveURL(/[?&]j=mccrae-1841-04-06(&|$)/);

    // Back at the shelf from an introduction.
    await page.getByTestId('diary-about').click();
    await page.getByTestId('intro-back').click();
    await expect(page.getByTestId('journal-shelf')).toBeVisible();
  });

  test('All journals goes back to the shelf, which remembers the place', async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem('country-map:journal-notice-accepted', '1'),
    );
    await page.goto('/?j=thomas-1839-01-22');
    await page.getByTestId('diary-shelf').click();
    const open = page.getByTestId('journal-open-thomas-1839');
    await expect(open).toContainText('Continue at 22 Jan 1839');
    await expect(page).not.toHaveURL(/[?&]j=/);
    await open.click();
    await expect(page.getByTestId('diary-page').getByRole('heading', { level: 3 })).toHaveText(
      'Tuesday 22 January 1839',
    );

    // An unknown entry id lands on the shelf rather than an empty book.
    await page.goto('/?j=nobody-1900-01-01');
    await expect(page.getByTestId('journal-shelf')).toBeVisible();
  });

  test('the view switch moves between journal and map, and Map View drops ?j=', async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem('country-map:journal-notice-accepted', '1'),
    );
    await page.goto(`/?j=${ENTRY}`);
    await expect(page.getByTestId('diary-page')).toBeVisible();
    await expect(page.getByTestId('map-canvas')).toBeVisible();

    // Reader View: the journal alone, with the manuscript page already on show.
    await page.getByTestId('view-reader').click();
    await expect(page).toHaveURL(/[?&]v=reader(&|$)/);
    await expect(page.getByTestId('map-canvas')).toHaveCount(0);
    await expect(page.getByTestId('diary-page').getByTestId('page-image').first()).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`[?&]j=${ENTRY}(&|$)`));

    // Interactive View with the journal slid away: the map alone.
    await page.getByTestId('view-interactive').click();
    await page.getByTestId('journal-toggle').click();
    await expect(page.getByTestId('diary')).toBeHidden();
    await expect(page.getByTestId('map-canvas')).toBeVisible();

    // A journal pin on the map brings the journal back beside it.
    await page.getByTestId('journal-pin-yarra-camp-1839').getByRole('button').click();
    await expect(page.getByTestId('diary-page')).toBeVisible();
    await expect(page).toHaveURL(/[?&]v=interactive(&|$)/);

    // A pin for another place: the camera centres on it without changing the zoom.
    await waitForMapIdle(page);
    await page.evaluate(() => window.__map!.jumpTo({ zoom: 11 }));
    await waitForMapIdle(page);
    // (Pins this close together overlap, so the click is sent straight to the button.)
    await page
      .getByTestId('journal-pin-yarra-banks-1839')
      .getByRole('button')
      .dispatchEvent('click');
    await expect(page.getByTestId('journal-pin-yarra-banks-1839')).toHaveAttribute(
      'data-target',
      'true',
    );
    await waitForMapIdle(page);
    expect((await getCamera(page)).zoom).toBeCloseTo(11, 1);
  });
});
