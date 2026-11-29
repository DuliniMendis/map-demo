# WS10 — Protector journals: interactive diary + map

Brief for Claude Code. Read `PLAN.md`, `docs/contracts.md` and this file. Source transcriptions are in
`transcriptions/william-thomas-journal-1839/` (start with its `README.md`).

## 1. Intent

Let a reader open the journals of the Port Phillip Aboriginal Protectorate (Assistant Protector William
Thomas, and later Chief Protector George Augustus Robinson), read them day by day like a diary, and see on
the existing 3D map of Australia where each entry took place and whose Country that was.

The wider project trains a handwriting-recognition model to transcribe the untranscribed Protectorate
records (e.g. PROV VPRS 4410, SLNSW MLMSS 214 vols 6–20). This viewer is how those transcriptions will be
read, checked and shared. It must work for 5 pages today and thousands of pages later.

## 2. Who it is for

- Aboriginal communities and Traditional Owners (Wurundjeri Woi-wurrung, Bunurong and other Kulin nations):
  finding ancestors, places and language in the records.
- Historians, family historians, students and teachers.
- The project team: checking machine transcriptions against the page image.

## 3. What the reader can do (v1)

1. **Diary view** — a side panel (beside the existing nations panel, or a mode switch) listing entries by
   date. Selecting an entry shows its transcription.
2. **Page view** — the original manuscript page beside the transcription, loaded live from the State
   Library of NSW IIIF server (deep zoom, e.g. OpenSeadragon or a simple IIIF tile viewer). No images are
   bundled.
3. **Map link** — each entry has zero or more places. Selecting an entry flies the camera to them (reuse
   `MapController.flyTo*` choreography) and shows markers; clicking a marker lists every entry that mentions
   that place.
4. **Country link** — each place shows the nearest AUSTLANG nation/language group already in
   `nations.json` (e.g. Woiwurrung for Melbourne), using the existing info card and disclaimer.
5. **Timeline** — a date scrubber (Jan 1839 → 1867) that filters markers and entries.
6. **Search** — full text across transcriptions (names, places, words), client-side.
7. **Shareable URL** — e.g. `?j=thomas-1839-01-24` alongside the existing `?n=` param.

Not in v1: editing transcriptions in the browser, user accounts, a backend.

## 4. Data

### Source files (already present)
`transcriptions/william-thomas-journal-1839/page-09.md` … `page-13.md`, diplomatic transcriptions of
MLMSS 214/vol. 1, Item 03, images 9–13 (4 Jan – 5 Feb 1839). Conventions: `[del: …]` struck text, `[?]`
uncertain reading, `[margin: …]`, `[note ✓: …]`, `[cont.]` continues across pages. Keep these markers;
render them (strike-through, dotted underline + tooltip for `[?]`, margin notes as side notes).

### Build step → `public/data/journals.json`
Write `scripts/build-journals.ts` (follow the WS3 script pattern) that parses the page files into:

```ts
interface JournalPage {
  id: string;            // "thomas-v1-i03-p009"
  writer: 'thomas' | 'robinson';
  callNumber: string;    // "MLMSS 214/vol. 1, Item 03"
  imageIndex: number;    // 9
  iiif: string;          // https://files-collection.sl.nsw.gov.au/iiif/2/4690%2F46902239.jpg
  recordUrl: string;     // https://collection.sl.nsw.gov.au/record/9arpwKEn
  text: string;          // transcription with markers intact
}
interface JournalEntry {
  id: string;            // "thomas-1839-01-24"
  date: string;          // ISO date; ranges allowed ("1839-01-17/1839-01-18")
  writer: 'thomas' | 'robinson';
  pageIds: string[];     // an entry can span pages
  text: string;          // the entry's text only
  marginNotes: string[];
  footnotes: string[];
  placeIds: string[];
  people: string[];      // names as written, e.g. "Billy Lonsdale" (marked uncertain where [?])
  sensitive?: string[];  // tags, see §6
  status: 'draft' | 'checked' | 'community-reviewed';
}
interface JournalPlace {
  id: string;            // "yarra-camp-1839"
  nameAsWritten: string; // "the Yarra Yarra"
  nameToday?: string;
  lngLat: [number, number];
  precision: 'exact' | 'approximate' | 'regional';
  source: string;        // how the location was decided (citation or reasoning)
}
```

Places in the first five pages (locations to be researched and cited, not guessed): Thomas's camp by the
Yarra Yarra; Melbourne (Police Magistrate's office; the brick maker's hut); crossing of the Yarra; Port
Phillip; Sydney (comparison only). Mark precision honestly; most 1839 places will be `approximate`.

## 5. UI notes

- Reuse the existing look (`src/ui`, `app.css`), React + zustand; add store slices `selectedEntryId`,
  `journalDateRange`, `showJournalLayer`.
- Journal markers must look different from nation markers (e.g. a book/quill icon) and sit on their own
  MapLibre layer that can be toggled in `LayerControls`.
- Transcription panel: entry date as heading, text in a readable serif, margin notes in the gutter, a
  "View original page" button opening the IIIF viewer, and the credit line
  "Mitchell Library, State Library of New South Wales".
- Accessible: keyboard navigation between entries, screen-reader text for markers.

## 6. Cultural safety (required)

- Show a content notice before first use: the records were written by colonial officials, use language of
  their time, and describe Aboriginal people, deaths and practices.
- Tag entries with `sensitive` (e.g. `body-modification`, `ceremony`, `named-person`, `violence`,
  `death`). Sensitive entries are collapsed behind a click-through.
- Keep the app's terminology rules (`PLAN.md`): UI says "people", "Country", "Nations & language groups";
  quoted historical text is shown as written and visibly marked as a quotation.
- Nothing is published publicly until reviewed with Traditional Owner organisations; `status` drives a
  visible "draft — not yet reviewed" badge.

## 7. Acceptance criteria

- The five 1839 pages load as entries (≈8 entries: 4, 13, 14, 15, 17/18, 22, 24 Jan; 5 Feb 1839).
- Selecting 24 Jan 1839 shows the text, its margin note and footnote, the page image, and flies to the
  Yarra camp with Woiwurrung shown as the Country.
- Deep link `?j=thomas-1839-01-24` restores that view.
- Search for "Wonguim" finds the 14 Jan entry.
- Unit tests for the parser (markers, `[cont.]` joins); Playwright test for select → fly → page image.
- Lighthouse/size limits in `.size-limit.json` still pass (IIIF images are not bundled).

## 8. Sources and rights

- Manuscript: William Thomas papers, MLMSS 214 (Mitchell Library, SLNSW). Volume 01 is marked
  "Out of copyright"; acknowledge the Mitchell Library. Record: https://collection.sl.nsw.gov.au/record/9arpwKEn
- IIIF image service: https://files-collection.sl.nsw.gov.au/iiif/2/ (requests above the server's pixel
  limit return 403; request ≤ ~2,000 px wide, or use tiles).
- Published transcription for checking: M. Stephens, *The Journal of William Thomas*, vols 1–3 (VACL, 2014)
  — in copyright; use only to check readings, do not copy its text into the app.
- Country data: AUSTLANG (AIATSIS, CC BY 4.0) as already used by the app.

## 9. Open questions

- Should the journal be a mode of the existing app or a separate route (`/journals`)?
- How to geolocate historic places reliably (Thomas's own place names, historical maps, Clark's place-name
  gazetteers) and who signs them off?
- Format for adding Robinson's journals and the model's future output (same schema; `writer` field).
