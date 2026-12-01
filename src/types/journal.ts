// WS10 — Protector journals. Shape of public/data/journals.json, written by scripts/build-journals.ts.
// See docs/workstreams/WS10-journal-diary.md §4; fields marked "WS10 addition" are not in that brief.

export type JournalWriter = 'thomas' | 'robinson' | 'macarthur' | 'mccrae' | 'gellibrand';

export interface JournalPage {
  id: string; // "thomas-v1-i03-p009"
  journalId: string; // JournalInfo.id
  writer: JournalWriter;
  callNumber: string; // "MLMSS 214/vol. 1, Item 03"
  imageIndex: number; // 9
  iiif: string; // IIIF image service base, without /full/…/default.jpg ('' when `image` is set)
  /** The page image itself, for libraries that serve a plain file instead of IIIF. */
  image?: string;
  /** Who to acknowledge for the page image, as the holding library asks. */
  credit: string;
  recordUrl: string;
  text: string; // transcription with markers intact
}

/** An illustration for an entry (data/journal-images.json + public/images/journal/<entry id>.webp). */
export interface JournalImage {
  src: string; // path under the site base
  alt: string;
  credit: string;
}

export interface JournalEntry {
  id: string; // "thomas-1839-01-24"
  journalId: string; // JournalInfo.id
  date: string; // ISO date; ranges allowed ("1839-01-17/1839-01-18")
  dateAsWritten: string; // WS10 addition: the entry's own heading, e.g. "Thursday & Friday 18"
  /** Letterbooks only: who the letter is to, from the writer's own note beside it. */
  addressee?: string;
  writer: JournalWriter;
  pageIds: string[]; // an entry can span pages
  /**
   * The entry's text only, markers intact: `[del: …]`, `word [?]`, `[…]`, `✓`. The build replaces the
   * `[cont.]` pair with `[pb: N]` where page N begins, and leaves `[cont: N]` at the end when page N
   * is not transcribed yet.
   */
  text: string;
  marginNotes: string[];
  footnotes: string[];
  placeIds: string[]; // the first is where the camera flies
  people: string[]; // names as written
  sensitive?: string[]; // tags, see the brief §6
  status: 'draft' | 'checked' | 'community-reviewed';
  image?: JournalImage; // WS10 addition
  /** WS10 addition: a recorded reading of `text` (public/audio/journal/<entry id>.mp3). */
  audio?: { src: string; credit: string };
}

export interface JournalPlace {
  id: string; // "yarra-camp-1839"
  nameAsWritten: string; // "the Yarra Yarra"
  nameToday?: string;
  lngLat: [number, number];
  precision: 'exact' | 'approximate' | 'regional';
  source: string; // how the location was decided (citation or reasoning)
  /** WS10 addition: whose Country this is, with where that statement comes from. Not a boundary. */
  country?: { name: string; source: string };
}

/** One physical journal (a library item), for the shelf the reader picks from. WS10 addition. */
export interface JournalInfo {
  id: string; // "thomas-1839"
  title: string; // "Journal, 4 January 1839 – 25 September 1840"
  writer: JournalWriter;
  summary: string; // one sentence on what the journal is
  callNumber: string; // "MLMSS 214/vol. 1, Item 03"
  recordUrl: string;
  /** Images in the library's digitised item; `pageCount` of them are transcribed so far. */
  imageCount?: number;
  /** Introduction shown before the first page: what this journal is, in a few paragraphs. */
  about?: string[];
  /** Whose handwriting the pages are in. */
  manuscript?: string;
  /** 'letters' for a letterbook (each entry is a letter); a journal when absent. */
  kind?: 'letters';
  pageCount: number;
  entryCount: number;
  /** ISO dates of the first and last transcribed entries. */
  firstDate: string;
  lastDate: string;
}

export interface JournalsFile {
  generatedAt: string; // ISO date
  journals: JournalInfo[];
  pages: JournalPage[];
  entries: JournalEntry[]; // sorted by date
  places: JournalPlace[];
}

/** Tags that put an entry behind a click-through (brief §6). `named-person` is shown as a tag only. */
export const COLLAPSING_TAGS: readonly string[] = [
  'body-modification',
  'ceremony',
  'violence',
  'death',
];
