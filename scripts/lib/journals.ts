/**
 * Pure parser for the diplomatic journal transcriptions (transcriptions/<journal>/page-NN.md) used by
 * scripts/build-journals.ts. Conventions are in the transcription folder's README and
 * docs/workstreams/WS10-journal-diary.md §4.
 */
import type {
  JournalEntry,
  JournalInfo,
  JournalPage,
  JournalPlace,
  JournalWriter,
  JournalsFile,
} from '../../src/types/journal.ts';

export interface ParsedPage {
  callNumber: string;
  imageIndex: number;
  iiif: string;
  /** Set instead of `iiif` when the image line is a plain file, not an IIIF address. */
  image?: string;
  /** Everything below the `---` rule, markers intact. */
  text: string;
}

const IIIF_SUFFIX = /\/full\/[^/]+\/\d+\/default\.jpg$/;

export function parsePage(md: string): ParsedPage {
  const rule = md.search(/^---\s*$/m);
  if (rule < 0) throw new Error('page file has no --- rule between its header and the text');
  const head = md.slice(0, rule);
  const text = md
    .slice(rule)
    .replace(/^---\s*\n/, '')
    .trim();

  const source = /^Source:\s*(.+?),\s*image\s+(\d+)\.?\s*$/m.exec(head);
  if (!source) throw new Error('page header has no "Source: <call number>, image <n>." line');
  const image = /^Image:\s*(\S+)\s*$/m.exec(head);
  if (!image) throw new Error('page header has no "Image: <IIIF url>" line');

  return {
    callNumber: source[1],
    imageIndex: Number(source[2]),
    ...(IIIF_SUFFIX.test(image[1])
      ? { iiif: image[1].replace(IIIF_SUFFIX, '') }
      : { iiif: '', image: image[1] }),
    text,
  };
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const DAY = '(?:Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day';
/** "January 4th — …", "Sunday 13 — …", "Thursday & Friday 18 — …". A month or a weekday is required. */
const ENTRY_HEAD = new RegExp(
  `^((?:(${MONTHS.join('|')}) )?(?:(${DAY})(?: & (${DAY}))? )?(\\d{1,2})(?:st|nd|rd|th)?) — (.*)$`,
);
/**
 * A letter in a letterbook starts with a line the transcriber adds (it is not in the manuscript):
 * `[letter: 1839-09-08 | G. A. Robinson, Chief Protector | Banks of the Yarra 8th Septr 1839]`,
 * giving the date, the addressee and the letter's heading as written.
 */
const LETTER_HEAD = /^\[letter: (\d{4}-\d{2}-\d{2}) \| ([^|\]]+?) \| ([^\]]+)\]$/;
/**
 * For journals whose dates the parser cannot find by itself (dates in the margin, or a run of days
 * under one heading), the transcriber marks each entry: `[entry: 1841-03-10/1841-03-20 | Tuesday
 * 10th March 1841]`, the date or range and then the heading as written.
 */
const ENTRY_MARK = /^\[entry: (\d{4}-\d{2}-\d{2})(?:\/(\d{4}-\d{2}-\d{2}))? \| ([^\]]+)\]$/;
const RUNNING_HEAD = /Journal \d{4}/;
const BLOCK_NOTE = /^\[(margin|note)([^:\]]*):\s*(.*)\]$/;
const CONT_FROM = /^\[cont\. from page \d+\]\s*/;
const CONT_TO = /\s*\[cont\. page (\d+)\]$/;

const pad = (n: number, width = 2) => String(n).padStart(width, '0');
const iso = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`;

function dropTrailingBlanks(lines: string[]) {
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
}

export interface ParseOptions {
  writer: JournalWriter;
  /** Year of the first entry; later pages roll over when the month does. */
  year: number;
  /** Page id for an image index, e.g. 9 → "thomas-v1-i03-p009". */
  pageId: (imageIndex: number) => string;
  /** Start of every entry id; the writer's name unless given (letters use e.g. "thomas-letter"). */
  idPrefix?: string;
}

/** What the transcription alone gives for an entry; the build adds places, people, tags and status. */
export type ParsedEntry = Pick<
  JournalEntry,
  | 'id'
  | 'date'
  | 'dateAsWritten'
  | 'addressee'
  | 'writer'
  | 'pageIds'
  | 'text'
  | 'marginNotes'
  | 'footnotes'
>;

/** Splits consecutive pages into dated entries, joining entries that run across a page break. */
export function parseEntries(pages: readonly ParsedPage[], opts: ParseOptions): ParsedEntry[] {
  const entries: ParsedEntry[] = [];
  let current: (ParsedEntry & { lines: string[] }) | null = null;
  let year = opts.year;
  let month = 0;
  let lastDay = 0;
  let pendingCont: string | null = null;
  const prefix = opts.idPrefix ?? opts.writer;
  const sameDay = new Map<string, number>();
  let marked = false;

  const finish = () => {
    if (!current) return;
    const { lines, ...entry } = current;
    entries.push({
      ...entry,
      text: lines
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim(),
    });
    current = null;
  };

  for (const page of pages) {
    const pageId = opts.pageId(page.imageIndex);
    const lines = page.text.split('\n');
    const first = lines.findIndex((l) => l.trim() !== '');
    if (first >= 0 && RUNNING_HEAD.test(lines[first])) lines.splice(0, first + 1);

    for (const raw of lines) {
      let line = raw.trimEnd();

      const note = BLOCK_NOTE.exec(line.trim());
      if (note) {
        if (!current) throw new Error(`page ${page.imageIndex}: a note comes before any entry`);
        if (!current.pageIds.includes(pageId)) current.pageIds.push(pageId);
        const qualifier = note[2].replace(/^[\s,]+/, '').trim();
        if (note[1] === 'note') {
          current.footnotes.push(note[3].trim());
        } else {
          // `[margin, beside "other flesh": …]` keeps where the note sits.
          current.marginNotes.push(qualifier ? `(${qualifier}) ${note[3].trim()}` : note[3].trim());
        }
        continue;
      }

      if (CONT_FROM.test(line)) {
        if (!current)
          throw new Error(`page ${page.imageIndex}: continues an entry that is missing`);
        line = line.replace(CONT_FROM, '');
        pendingCont = null;
        dropTrailingBlanks(current.lines);
        current.lines.push(`[pb: ${page.imageIndex}]`);
        if (!current.pageIds.includes(pageId)) current.pageIds.push(pageId);
      }

      const cont = CONT_TO.exec(line);
      if (cont) {
        line = line.replace(CONT_TO, '');
        pendingCont = cont[1];
      }

      const letter = LETTER_HEAD.exec(line.trim());
      if (letter) {
        finish();
        const base = `${prefix}-${letter[1]}`;
        // Several letters can share a day: the second is "-2", the third "-3".
        const nth = (sameDay.get(base) ?? 0) + 1;
        sameDay.set(base, nth);
        current = {
          id: nth === 1 ? base : `${base}-${nth}`,
          date: letter[1],
          dateAsWritten: letter[3].trim(),
          addressee: letter[2].trim(),
          writer: opts.writer,
          pageIds: [pageId],
          text: '',
          marginNotes: [],
          footnotes: [],
          lines: [],
        };
        marked = true;
        continue;
      }

      const mark = ENTRY_MARK.exec(line.trim());
      if (mark) {
        finish();
        current = {
          id: `${prefix}-${mark[1]}`,
          date: mark[2] ? `${mark[1]}/${mark[2]}` : mark[1],
          dateAsWritten: mark[3].trim(),
          writer: opts.writer,
          pageIds: [pageId],
          text: '',
          marginNotes: [],
          footnotes: [],
          lines: [],
        };
        // Marked journals never fall back to guessing dates from the text.
        marked = true;
        continue;
      }

      const head = marked ? null : ENTRY_HEAD.exec(line);
      if (head && (head[2] || head[3])) {
        finish();
        const day = Number(head[5]);
        if (head[2]) {
          const m = MONTHS.indexOf(head[2]) + 1;
          if (month && m < month) year++;
          month = m;
        } else if (!month) {
          throw new Error(`page ${page.imageIndex}: "${head[1]}" comes before any month is named`);
        } else if (day < lastDay) {
          month++;
          if (month > 12) {
            month = 1;
            year++;
          }
        }
        lastDay = day;
        const end = iso(year, month, day);
        // "Thursday & Friday 18": the number is the second day.
        const start = head[4] && day > 1 ? iso(year, month, day - 1) : end;
        current = {
          id: `${prefix}-${start}`,
          date: start === end ? end : `${start}/${end}`,
          dateAsWritten: head[1],
          writer: opts.writer,
          pageIds: [pageId],
          text: '',
          marginNotes: [],
          footnotes: [],
          lines: [head[6]],
        };
        continue;
      }

      if (current) current.lines.push(line);
      else if (line.trim() !== '') {
        throw new Error(`page ${page.imageIndex}: text before the first entry: "${line}"`);
      }
    }
  }

  // The last page runs on to one that is not transcribed yet.
  if (current && pendingCont) {
    const { lines } = current as { lines: string[] };
    dropTrailingBlanks(lines);
    lines.push(`[cont: ${pendingCont}]`);
  }
  finish();
  return entries;
}

/** Hand-kept facts per entry (data/journals/<journal>.json). */
export interface EntryAnnotation {
  placeIds: string[];
  people?: string[];
  sensitive?: string[];
  status?: JournalEntry['status'];
  /** For scripts/journal-images.ts. */
  image?: { prompt: string; alt: string };
}

export interface JournalAnnotations {
  /** Journal id, e.g. "thomas-1839". */
  id: string;
  title: string;
  summary: string;
  /** Images in the library's digitised item, when known. */
  imageCount?: number;
  /** Introduction shown before the first page: what this journal is, in a few paragraphs. */
  about?: string[];
  /** One or two sentences on whose handwriting the pages are in. */
  manuscript?: string;
  /** Acknowledgement the holding library asks for; the Mitchell Library when absent. */
  credit?: string;
  /** Voice for scripts/journal-audio.ts: an ElevenLabs voice id and its name. */
  voice?: { id: string; name: string };
  /** A letterbook rather than a journal: entries are letters, each with an addressee. */
  kind?: 'journal' | 'letters';
  /** Start of this journal's entry ids, when the writer's name alone would clash with another. */
  idPrefix?: string;
  writer: JournalWriter;
  year: number;
  /** Folder with page-NN.md files, relative to the repo root. */
  dir: string;
  recordUrl: string;
  /** Prefix for page ids, e.g. "thomas-v1-i03". */
  pagePrefix: string;
  places: JournalPlace[];
  entries: Record<string, EntryAnnotation>;
}

export type JournalImageManifest = Record<string, { alt: string; credit: string }>;
export type JournalAudioManifest = Record<string, { credit: string }>;

/** Joins parsed pages with their annotations. Throws on anything missing or unknown. */
export function assembleJournal(
  parsed: readonly ParsedPage[],
  ann: JournalAnnotations,
  images: JournalImageManifest = {},
  audio: JournalAudioManifest = {},
): Pick<JournalsFile, 'pages' | 'entries' | 'places'> & { journal: JournalInfo } {
  const pageId = (i: number) => `${ann.pagePrefix}-p${pad(i, 3)}`;
  const pages: JournalPage[] = parsed.map((p) => ({
    id: pageId(p.imageIndex),
    journalId: ann.id,
    writer: ann.writer,
    callNumber: p.callNumber,
    imageIndex: p.imageIndex,
    iiif: p.iiif,
    ...(p.image ? { image: p.image } : {}),
    credit: ann.credit ?? 'Mitchell Library, State Library of New South Wales',
    recordUrl: ann.recordUrl,
    text: p.text,
  }));

  const placeIds = new Set(ann.places.map((p) => p.id));
  const seen = new Set<string>();
  const entries: JournalEntry[] = parseEntries(parsed, {
    writer: ann.writer,
    year: ann.year,
    pageId,
    idPrefix: ann.idPrefix,
  }).map((e) => {
    const a = ann.entries[e.id];
    if (!a) throw new Error(`entry ${e.id} has no annotations (places, people, tags)`);
    seen.add(e.id);
    for (const id of a.placeIds) {
      if (!placeIds.has(id)) throw new Error(`entry ${e.id} names unknown place "${id}"`);
    }
    const image = images[e.id];
    const voice = audio[e.id];
    return {
      ...e,
      journalId: ann.id,
      placeIds: a.placeIds,
      people: a.people ?? [],
      ...(a.sensitive?.length ? { sensitive: a.sensitive } : {}),
      status: a.status ?? 'draft',
      ...(image ? { image: { src: `images/journal/${e.id}.webp`, ...image } } : {}),
      ...(voice ? { audio: { src: `audio/journal/${e.id}.mp3`, ...voice } } : {}),
    };
  });
  for (const id of Object.keys(ann.entries)) {
    if (!seen.has(id)) throw new Error(`annotations for ${id}, which is not in the transcription`);
  }
  for (const id of Object.keys(images)) {
    if (!seen.has(id)) throw new Error(`picture for ${id}, which is not in the transcription`);
  }
  for (const p of ann.places) {
    const [lng, lat] = p.lngLat;
    if (!(lng >= 96 && lng <= 168 && lat >= -45 && lat <= -8)) {
      throw new Error(`place ${p.id} is outside Australia: ${String(p.lngLat)}`);
    }
    if (!p.source.trim()) throw new Error(`place ${p.id} has no source for its location`);
  }

  const first = entries[0];
  const last = entries.at(-1);
  if (!first || !last || !pages[0]) throw new Error(`journal ${ann.id} has no entries`);
  const journal: JournalInfo = {
    id: ann.id,
    title: ann.title,
    writer: ann.writer,
    summary: ann.summary,
    callNumber: pages[0].callNumber,
    recordUrl: ann.recordUrl,
    ...(ann.imageCount ? { imageCount: ann.imageCount } : {}),
    ...(ann.kind === 'letters' ? { kind: 'letters' as const } : {}),
    ...(ann.about?.length ? { about: ann.about } : {}),
    ...(ann.manuscript ? { manuscript: ann.manuscript } : {}),
    pageCount: pages.length,
    entryCount: entries.length,
    firstDate: first.date.split('/')[0] ?? first.date,
    lastDate: last.date.split('/').at(-1) ?? last.date,
  };
  return { journal, pages, entries, places: ann.places };
}
