// WS10 — the diary: a leather-bound journal open at one entry, shown in the side column in place of
// the nations list. The left page carries the transcription, the right page the picture, the places
// and the manuscript. Moving to another entry turns the page; selecting an entry (here or from a map
// marker) flies the map to where it took place (JournalLayer.tsx).
// Brief: docs/workstreams/WS10-journal-diary.md.
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import portraitSources from '../../data/author-portraits.json';
import { ViewSwitch } from '../home/ViewSwitch';
import { useAppStore } from '../store/useAppStore';
import { COLLAPSING_TAGS } from '../types/journal';
import type {
  JournalEntry,
  JournalInfo,
  JournalPage,
  JournalPlace,
  JournalWriter,
} from '../types/journal';
import { Disclaimer } from '../ui/Disclaimer';
import { useMediaQuery } from '../ui/useMediaQuery';
import {
  formatEntryDate,
  formatShortDate,
  nearestNation,
  plainText,
  reflow,
  searchEntries,
  tokenise,
} from './markup';
import { SCENES } from './scenes';
import { canReadAloud, playPageTurn, readAloud, type Reader } from './sound';
import { WRITERS, matchesFilter, type JournalFilter } from './writers';
import './journal.css';

export const NOTICE_STORAGE_KEY = 'country-map:journal-notice-accepted';
/** Wide enough for the book to lie open as a two-page spread beside the map. */
export const SPREAD_QUERY = '(min-width: 1200px)';
/** The Reader View has the whole screen, so the spread fits sooner. */
export const READER_SPREAD_QUERY = '(min-width: 900px)';
/** How long a page takes to turn; journal.css uses the same value through `--turn`. */
export const TURN_MS = 900;

const PORTRAIT_SOURCES: Partial<Record<JournalWriter, { source: string; copy: string }>> =
  portraitSources;

const TAG_LABELS: Record<string, string> = {
  'body-modification': 'describes marks on people’s bodies',
  ceremony: 'describes a cultural practice',
  'named-person': 'names a person',
  violence: 'describes violence',
  death: 'describes a death',
};

const STATUS_LABELS: Record<JournalEntry['status'], string> = {
  draft: 'Draft transcription',
  checked: 'Transcription checked against the page. Community review pending.',
  'community-reviewed': 'Community-reviewed transcription',
};

/**
 * While a page turns, the pages are drawn more than once (the leaf's two faces and what lies under
 * it). Only the settled, "live" copy is interactive and carries ids and test ids.
 */
const LiveContext = createContext(true);
function useTid(): (name: string) => string | undefined {
  const live = useContext(LiveContext);
  return (name) => (live ? name : undefined);
}

function readAccepted(): boolean {
  try {
    return window.localStorage.getItem(NOTICE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Transcription text with the writer's deletions, doubtful readings and page breaks marked. */
function Transcription({ text }: { text: string }): ReactNode {
  return tokenise(text).map((t, i) => {
    switch (t.type) {
      case 'text':
        return t.text;
      case 'del':
        return (
          <del key={i} title="Struck through in the manuscript">
            {t.text}
          </del>
        );
      case 'uncertain':
        return (
          <span key={i} className="diary-uncertain" title="Uncertain reading: check the page">
            {t.text}
            <span className="visually-hidden"> (uncertain reading)</span>
          </span>
        );
      case 'illegible':
        return (
          <span key={i} className="diary-uncertain" title="Illegible in the manuscript">
            […]
          </span>
        );
      case 'mark':
        return (
          <sup key={i} className="diary-mark" title="The writer’s mark for a note (below)">
            ✓
          </sup>
        );
      case 'pageBreak':
        return (
          <span key={i} className="diary-pagebreak">
            page {t.page} begins
          </span>
        );
      case 'continues':
        return (
          <span key={i} className="diary-pagebreak">
            continues on page {t.page}, not yet transcribed
          </span>
        );
    }
  });
}

/** Width asked of an IIIF server for the preview of a manuscript page (shown at half this). */
const THUMB_PX = 200;

/**
 * A small image of the page for the preview, or null where the library offers none. IIIF servers
 * scale on request; State Library Victoria's delivery server has its own thumbnail call (its full
 * page files run to several megabytes, too heavy for a preview).
 */
function thumbnailOf(page: JournalPage): string | null {
  if (!page.image) return `${page.iiif}/full/${THUMB_PX},/0/default.jpg`;
  return page.image.includes('dps_func=stream')
    ? page.image.replace('dps_func=stream', 'dps_func=thumbnail')
    : null;
}

/** The manuscript page, loaded from the library's IIIF server only when asked for. */
function Facsimile({ page }: { page: JournalPage }) {
  const tid = useTid();
  // The Reader View has no map to look at, so the manuscript is on show from the start.
  const [open, setOpen] = useState(() => useAppStore.getState().view === 'reader');
  const [zoomed, setZoomed] = useState(false);
  const [failed, setFailed] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);
  const thumb = thumbnailOf(page);
  const id = useId();
  return (
    <div className="diary-facsimile">
      <button
        type="button"
        className="diary-facsimile__toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        data-testid={tid(`view-page-${page.imageIndex}`)}
      >
        {/* A small preview of the page, until the page itself is opened below. */}
        {!open && thumb && !thumbFailed && (
          <img
            className="diary-facsimile__thumb"
            src={thumb}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setThumbFailed(true)}
            data-testid={tid(`page-thumb-${page.imageIndex}`)}
          />
        )}
        <span>
          <strong>
            {open ? 'Hide' : 'View'} page {page.imageIndex}
          </strong>
          {!open && (
            <span className="diary-facsimile__hint">
              The manuscript in {WRITERS[page.writer].name}’s hand
            </span>
          )}
        </span>
      </button>
      {open && (
        <figure id={id} className="diary-facsimile__figure">
          {failed ? (
            <p className="diary-note">
              The page image could not be loaded from the State Library’s server.{' '}
              <a href={page.recordUrl} target="_blank" rel="noreferrer">
                Open the library record
              </a>
              .
            </p>
          ) : (
            <div className="diary-facsimile__scroll" data-zoomed={zoomed} tabIndex={0}>
              <img
                src={page.image ?? `${page.iiif}/full/${zoomed ? 1800 : 900},/0/default.jpg`}
                alt={`Manuscript page ${page.imageIndex}, ${WRITERS[page.writer].name}`}
                referrerPolicy="no-referrer"
                onError={() => setFailed(true)}
                data-testid={tid('page-image')}
              />
            </div>
          )}
          <figcaption>
            {page.callNumber}, image {page.imageIndex}. {page.credit}.{' '}
            {!failed && (
              <button type="button" className="diary-link" onClick={() => setZoomed((z) => !z)}>
                {zoomed ? 'Fit to width' : 'Zoom in'}
              </button>
            )}
            {!failed && ' · '}
            <a href={page.recordUrl} target="_blank" rel="noreferrer">
              Library record
            </a>
          </figcaption>
        </figure>
      )}
    </div>
  );
}

/** The entry's picture, with its little animation where the entry has a story to act out. */
function Illustration({ entry }: { entry: JournalEntry }) {
  const tid = useTid();
  const uid = useId();
  const reducedMotion = useAppStore((s) => s.reducedMotion);
  const [playing, setPlaying] = useState(!reducedMotion);
  const image = entry.image;
  if (!image) return null;
  const scene = SCENES[entry.id];
  const src = `${import.meta.env.BASE_URL}${image.src}`;
  return (
    <figure className="diary-figure">
      <div className="diary-figure__frame" data-paused={!playing}>
        <img src={src} alt={image.alt} width={960} height={960} />
        {scene?.layers.map((l, i) => (
          // The picture is square and shown 4:3, cut from its middle; the overlay is cut the same.
          <svg
            key={i}
            className="diary-scene"
            viewBox="0 120 960 720"
            preserveAspectRatio="xMidYMid slice"
            style={{ mixBlendMode: l.blend }}
            aria-hidden="true"
            data-testid={tid('diary-scene')}
          >
            {l.draw(`${uid}${i}`, src)}
          </svg>
        ))}
        {scene && (
          <button
            type="button"
            className="diary-figure__pause"
            aria-label={playing ? 'Pause the animation' : 'Play the animation'}
            title={playing ? 'Pause the animation' : 'Play the animation'}
            aria-pressed={!playing}
            onClick={() => setPlaying((p) => !p)}
            data-testid={tid('diary-scene-toggle')}
          >
            <span aria-hidden="true">{playing ? '❚❚' : '▶'}</span>
          </button>
        )}
      </div>
      <figcaption className="diary-credit">AI-generated illustration of the entry.</figcaption>
    </figure>
  );
}

function Where({ entry, places }: { entry: JournalEntry; places: JournalPlace[] }) {
  const tid = useTid();
  const nations = useAppStore((s) => s.nations);
  const focusedPlaceId = useAppStore((s) => s.focusedPlaceId);
  const reader = useAppStore((s) => s.view === 'reader');
  const { focusPlace, select, setView } = useAppStore.getState();
  const mine = entry.placeIds
    .map((id) => places.find((p) => p.id === id))
    .filter((p): p is JournalPlace => Boolean(p));
  const shown = mine.find((p) => p.id === focusedPlaceId) ?? mine[0];
  const near = shown ? nearestNation(shown, nations) : null;
  if (!shown) return <p className="diary-note">No place is recorded for this entry yet.</p>;

  return (
    <section className="diary-where" aria-label="Where this entry took place">
      <h4 className="diary-label">
        {reader ? 'Where (opens the Interactive View)' : 'On the map'}
      </h4>
      <ul className="diary-places">
        {mine.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              className="diary-chip"
              aria-pressed={p.id === shown.id}
              onClick={() => {
                focusPlace(p.id);
                if (reader) setView('interactive');
              }}
              data-testid={tid(`place-chip-${p.id}`)}
            >
              {p.nameToday ?? p.nameAsWritten}
            </button>
          </li>
        ))}
      </ul>
      <p className="diary-where__written">
        In the journal: <q>{shown.nameAsWritten}</q>.{' '}
        {shown.precision === 'exact'
          ? 'Located.'
          : shown.precision === 'approximate'
            ? 'Approximate location.'
            : 'A region, not a spot.'}
      </p>
      {shown.country && (
        <p className="diary-country" data-testid={tid('diary-country')}>
          <strong>Country:</strong> {shown.country.name}
        </p>
      )}
      {near && (
        <p className="diary-note">
          Nearest point in this map’s nations and language groups:{' '}
          <button
            type="button"
            className="diary-link"
            onClick={() => {
              if (reader) setView('interactive');
              select(near.nation.id);
            }}
            data-testid={tid('diary-nation-link')}
          >
            {near.nation.name}
          </button>{' '}
          (about {Math.round(near.km)} km).
        </p>
      )}
      <details className="diary-details">
        <summary>Editorial note on this location</summary>
        <p>{shown.source}</p>
        {shown.country && <p>Country: {shown.country.source}</p>}
        {near && <Disclaimer variant="inline" />}
      </details>
    </section>
  );
}

/** "Read aloud": the entry's recording (or the browser's voice), with pause and stop. */
function ReadAloud({ entry }: { entry: JournalEntry }) {
  const [status, setStatus] = useState<'idle' | 'playing' | 'paused'>('idle');
  const reader = useRef<Reader | null>(null);
  // Turning the page (this unmounts) or closing the diary stops the voice.
  useEffect(
    () => () => {
      reader.current?.stop();
      reader.current = null;
    },
    [],
  );
  if (!canReadAloud(entry)) return null;

  const stop = () => {
    reader.current?.stop();
    reader.current = null;
    setStatus('idle');
  };
  const toggle = () => {
    if (status === 'playing') {
      reader.current?.pause();
      setStatus('paused');
    } else if (status === 'paused') {
      reader.current?.resume();
      setStatus('playing');
    } else {
      reader.current = readAloud(entry, () => {
        reader.current = null;
        setStatus('idle');
      });
      if (reader.current) setStatus('playing');
    }
  };

  return (
    <div className="diary-voice" data-status={status}>
      <button
        type="button"
        className="cm-button cm-button--quiet"
        onClick={toggle}
        data-testid="diary-read-aloud"
      >
        <span aria-hidden="true">{status === 'playing' ? '❚❚' : '▶'}</span>{' '}
        {status === 'playing' ? 'Pause' : status === 'paused' ? 'Resume' : 'Read aloud'}
      </button>
      {status !== 'idle' && (
        <button type="button" className="diary-link" onClick={stop}>
          Stop
        </button>
      )}
      <span className="diary-voice__credit">
        {entry.audio ? entry.audio.credit : 'Read by your browser’s voice'}
      </span>
    </div>
  );
}

interface LeftProps {
  entry: JournalEntry;
  revealed: boolean;
  onReveal: () => void;
}

/** Left-hand page: the date and the transcription, with its margin notes and footnotes. */
function LeftPage({ entry, revealed, onReveal }: LeftProps) {
  const live = useContext(LiveContext);
  const tid = useTid();
  const recordUrl = useAppStore(
    (s) => s.journal?.pages.find((p) => p.id === entry.pageIds[0])?.recordUrl,
  );
  const headingRef = useRef<HTMLHeadingElement>(null);
  const writer = WRITERS[entry.writer];
  const tags = entry.sensitive ?? [];
  const hidden = !revealed && tags.some((t) => COLLAPSING_TAGS.includes(t));
  // Reading view runs each paragraph on; the manuscript's own line breaks are one click away.
  const [manuscriptLines, setManuscriptLines] = useState(false);

  // Announce the new page to screen readers and keyboard users once it has turned.
  useEffect(() => {
    if (live) headingRef.current?.focus({ preventScroll: true });
  }, [live, entry.id]);

  return (
    <>
      <p className="diary-page__kicker">
        {writer.name} · {writer.role}
      </p>
      {entry.addressee && (
        <p className="diary-page__to" data-testid={tid('diary-addressee')}>
          Letter to {entry.addressee}
        </p>
      )}
      <h3
        id={live ? `${entry.id}-title` : undefined}
        ref={headingRef}
        tabIndex={-1}
        className="diary-page__date"
      >
        {formatEntryDate(entry.date)}
      </h3>
      <p className="diary-badges">
        <span className="diary-badge" data-status={entry.status} data-testid={tid('diary-status')}>
          {STATUS_LABELS[entry.status]}
        </span>
        {tags.map((t) => (
          <span key={t} className="diary-badge diary-badge--tag">
            {TAG_LABELS[t] ?? t}
          </span>
        ))}
      </p>

      {hidden ? (
        <div className="diary-gate" data-testid={tid('diary-sensitive')}>
          <p>
            This entry {tags.map((t) => TAG_LABELS[t] ?? t).join(' and ')}, in the words of a
            colonial official.
          </p>
          <button type="button" className="cm-button" onClick={onReveal}>
            Show the entry
          </button>
        </div>
      ) : (
        <>
          {live && <ReadAloud entry={entry} />}
          <blockquote className="diary-quote" cite={recordUrl}>
            <p className="diary-label">
              {entry.addressee
                ? 'A copy of the letter, as written'
                : `As written by ${writer.name}`}{' '}
              (headed “{entry.dateAsWritten}”)
            </p>
            <p
              className="diary-text"
              lang="en"
              data-lines={manuscriptLines ? 'manuscript' : 'flow'}
              data-testid={tid('diary-text')}
            >
              {(manuscriptLines ? entry.text : reflow(entry.text))
                .split(/\n{2,}/)
                .map((para, i) => (
                  <span key={i} className="diary-para">
                    <Transcription text={para} />
                  </span>
                ))}
            </p>
            {live && (
              <button
                type="button"
                className="diary-link diary-lines"
                aria-pressed={manuscriptLines}
                onClick={() => setManuscriptLines((v) => !v)}
                data-testid="diary-lines-toggle"
              >
                {manuscriptLines ? 'Run the lines on' : 'Break lines as in the manuscript'}
              </button>
            )}
            {entry.marginNotes.length > 0 && (
              <aside className="diary-margin" aria-label="Notes in the margin">
                <p className="diary-label">In the margin</p>
                {entry.marginNotes.map((n, i) => (
                  <p key={i} className="diary-margin__note" data-testid={tid('diary-margin-note')}>
                    <Transcription text={n} />
                  </p>
                ))}
              </aside>
            )}
            {entry.footnotes.length > 0 && (
              <ol className="diary-footnotes" aria-label="The writer’s notes">
                {entry.footnotes.map((n, i) => (
                  <li key={i} data-testid={tid('diary-footnote')}>
                    <span aria-hidden="true">✓ </span>
                    <Transcription text={n} />
                  </li>
                ))}
              </ol>
            )}
          </blockquote>
        </>
      )}
    </>
  );
}

/** Right-hand page: the picture, where it happened, the names and the manuscript itself. */
function RightPage({ entry, revealed }: { entry: JournalEntry; revealed: boolean }) {
  const journal = useAppStore((s) => s.journal)!;
  const pages = entry.pageIds
    .map((id) => journal.pages.find((p) => p.id === id))
    .filter((p): p is JournalPage => Boolean(p));
  const hidden = !revealed && (entry.sensitive ?? []).some((t) => COLLAPSING_TAGS.includes(t));
  const reader = useAppStore((s) => s.view === 'reader');
  const facsimiles = (
    <section className="diary-pages" aria-label="Original manuscript">
      <h4 className="diary-label">Original manuscript</h4>
      {pages.map((p) => (
        <Facsimile key={p.id} page={p} />
      ))}
    </section>
  );

  return (
    <>
      <Illustration entry={entry} />
      {/* Reader View: the manuscript sits with the illustration, ahead of the map details. */}
      {reader && pages.length > 0 && facsimiles}
      <Where entry={entry} places={journal.places} />
      {!hidden && entry.people.length > 0 && (
        <p className="diary-note">
          Names as written: {entry.people.map((p) => plainText(p)).join(', ')}.
          {entry.people.some((p) => p.includes('[?]')) && ' Some readings are uncertain.'}
        </p>
      )}
      {!reader && pages.length > 0 && facsimiles}
    </>
  );
}

interface Turn {
  from: string;
  to: string;
  dir: 'next' | 'prev';
}

/** The open book: two pages (one column on narrow screens) and, while turning, the moving leaf. */
function Book({
  shown,
  turn,
  spread,
}: {
  shown: JournalEntry;
  turn: Turn | null;
  spread: boolean;
}) {
  const entries = useAppStore((s) => s.journal?.entries) ?? [];
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());
  const from = shown;
  const to = (turn && entries.find((e) => e.id === turn.to)) || shown;
  const next = turn?.dir !== 'prev';

  const left = (e: JournalEntry) => (
    <LeftPage
      entry={e}
      revealed={revealed.has(e.id)}
      onReveal={() => setRevealed((r) => new Set(r).add(e.id))}
    />
  );
  const right = (e: JournalEntry) => <RightPage entry={e} revealed={revealed.has(e.id)} />;

  // What lies flat, and what is on the two faces of the turning leaf.
  // Spread, forwards: the right page lifts and lands face down on the left, showing the new left
  // page on its back and uncovering the new right page. Backwards is the mirror image.
  // One column: the whole page lifts away (forwards) or is laid back down (backwards).
  let baseLeft = shown;
  let baseRight = shown;
  let front: ReactNode = null;
  let back: ReactNode = null;
  if (turn && spread) {
    baseLeft = next ? from : to;
    baseRight = next ? to : from;
    front = next ? right(from) : left(from);
    back = next ? left(to) : right(to);
  } else if (turn) {
    baseLeft = baseRight = next ? to : from;
    front = left(next ? from : to);
  }

  return (
    <div className="book" data-layout={spread ? 'spread' : 'single'}>
      <div className="book__cover">
        <div
          className="book__block"
          data-testid={turn ? undefined : 'diary-page'}
          aria-labelledby={turn ? undefined : `${shown.id}-title`}
          role="group"
        >
          <LiveContext value={!turn}>
            <div className="book__scroll" inert={turn !== null}>
              <div className="book__page book__page--left" key={`l-${baseLeft.id}`}>
                {left(baseLeft)}
              </div>
              <div className="book__page book__page--right" key={`r-${baseRight.id}`}>
                {right(baseRight)}
              </div>
            </div>
          </LiveContext>
          <div className="book__spine" aria-hidden="true" />
          {turn && (
            <LiveContext value={false}>
              <div className="book__leaf" data-dir={turn.dir} aria-hidden="true" inert>
                <div className="book__face book__face--front book__page">{front}</div>
                <div className="book__face book__face--back book__page">{back}</div>
              </div>
            </LiveContext>
          )}
        </div>
      </div>
    </div>
  );
}

interface ShelfProps {
  journals: JournalInfo[];
  /** Where the reader left each journal during this visit. */
  lastRead: Readonly<Record<string, string>>;
  onOpen: (journal: JournalInfo) => void;
}

/** The shelf: every transcribed journal as a closed book. Opening one goes to its pages. */
function Shelf({ journals, lastRead, onOpen }: ShelfProps) {
  const entries = useAppStore((s) => s.journal?.entries) ?? [];
  const filter = useAppStore((s) => s.journalFilter);
  const { author } = filter;
  const { setJournalFilter } = useAppStore.getState();
  const setAuthor = (a: JournalFilter['author']) => setJournalFilter({ author: a });
  // Only authors who are on the shelf are offered, each with how many books it would show.
  const authors = [...new Set(journals.map((j) => j.writer))];
  const count = (a: JournalFilter['author']) =>
    journals.filter((j) => matchesFilter(j, { author: a })).length;
  const shown = journals.filter((j) => matchesFilter(j, filter));

  return (
    <div className="shelf" data-testid="journal-shelf">
      <p className="shelf__intro">
        {journals.length === 1
          ? 'One journal has'
          : `${journals.length} journals and letterbooks have`}{' '}
        been transcribed so far. Choose one to open it.
      </p>
      <div className="shelf__filters" role="search" aria-label="Filter the journals">
        <div className="shelf-filter" role="group" aria-label="Author">
          <button
            type="button"
            aria-pressed={author === 'all'}
            onClick={() => setAuthor('all')}
            data-testid="shelf-author-all"
          >
            <span className="shelf-filter__face" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="28" height="28" focusable="false">
                <path
                  d="M5 4h3v16H5zM10 4h3v16h-3zM15.5 5.2l2.9-.8 3.6 14.4-2.9.8z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span>
              All authors <span className="shelf-filter__count">{count('all')}</span>
            </span>
          </button>
          {authors.map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={author === a}
              onClick={() => setAuthor(a)}
              data-testid={`shelf-author-${a}`}
            >
              {WRITERS[a].portrait ? (
                <img
                  className="shelf-filter__face"
                  src={`${import.meta.env.BASE_URL}${WRITERS[a].portrait}`}
                  alt=""
                />
              ) : (
                <span className="shelf-filter__face" aria-hidden="true">
                  {WRITERS[a].name
                    .split(' ')
                    .map((w) => w[0])
                    .join('')}
                </span>
              )}
              <span>
                {WRITERS[a].name} <span className="shelf-filter__count">{count(a)}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
      <p className="visually-hidden" role="status">
        Showing {shown.length} of {journals.length}
      </p>
      {shown.length === 0 && (
        <p className="shelf__more" data-testid="shelf-empty">
          Nothing by this author yet.{' '}
          <button type="button" className="shelf__reset" onClick={() => setAuthor('all')}>
            Show everything
          </button>
        </p>
      )}
      <ul className="shelf__list">
        {shown.map((j) => {
          const writer = WRITERS[j.writer];
          const resume = entries.find((e) => e.id === lastRead[j.id]);
          const years = [j.firstDate.slice(0, 4), j.lastDate.slice(0, 4)];
          return (
            <li key={j.id} className="shelf-book">
              <span className="shelf-book__cover" aria-hidden="true">
                {writer.portrait && (
                  <img
                    className="shelf-book__face"
                    src={`${import.meta.env.BASE_URL}${writer.portrait}`}
                    alt=""
                  />
                )}
                <span className="shelf-book__label">
                  {writer.name.split(' ').at(-1)}
                  <br />
                  {years[0] === years[1] ? years[0] : `${years[0]}–${years[1]?.slice(2)}`}
                  {j.kind === 'letters' && (
                    <>
                      <br />
                      Letters
                    </>
                  )}
                </span>
              </span>
              <div className="shelf-book__info">
                <h3 className="shelf-book__title">{j.title}</h3>
                <p className="shelf-book__writer">{writer.name}</p>
                <p className="shelf-book__summary">{j.summary}</p>
                {j.entryCount > 1 && (
                  <p className="shelf-book__facts">
                    {j.entryCount} {j.kind === 'letters' ? 'letters' : 'entries'} available ·{' '}
                    {formatShortDate(j.firstDate)}
                    {j.lastDate !== j.firstDate && ` to ${formatShortDate(j.lastDate)}`}
                  </p>
                )}
                <button
                  type="button"
                  className="diary-link shelf-book__open"
                  onClick={() => onOpen(j)}
                  data-testid={`journal-open-${j.id}`}
                >
                  {resume
                    ? `Continue at ${formatShortDate(resume.date)}`
                    : j.entryCount === 1
                      ? `Read the ${j.kind === 'letters' ? 'letter' : 'entry'} of ${formatEntryDate(j.firstDate, false)}`
                      : j.kind === 'letters'
                        ? 'Open the letterbook'
                        : 'Open the journal'}{' '}
                  <span aria-hidden="true">→</span>
                </button>
                <details className="diary-details shelf-book__source">
                  <summary>Source details</summary>
                  <p>
                    {j.pageCount}
                    {j.imageCount ? ` of ${j.imageCount}` : ''} pages transcribed
                  </p>
                  <p>
                    <a href={j.recordUrl}>{j.callNumber}</a>
                  </p>
                </details>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="shelf__more">More journals will appear here as they are transcribed.</p>
    </div>
  );
}

interface IntroProps {
  journal: JournalInfo;
  /** The entry the reader left off at, if they have been in this journal already. */
  resume: JournalEntry | null;
  onStart: () => void;
  onBack: () => void;
}

/**
 * The opening spread of a journal: who wrote it, and what it is, before the first page. Readers
 * arrive here from the shelf, and can come back to it from inside the journal.
 */
function Intro({ journal, resume, onStart, onBack }: IntroProps) {
  const writer = WRITERS[journal.writer];
  const portraitSource = PORTRAIT_SOURCES[journal.writer];
  const spread = useMediaQuery(READER_SPREAD_QUERY);
  const letters = journal.kind === 'letters';
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), []);
  return (
    <>
      <nav className="diary-nav" aria-label="Introduction">
        <button
          type="button"
          className="cm-button cm-button--quiet"
          onClick={onBack}
          data-testid="intro-back"
        >
          <span aria-hidden="true">‹</span> All journals
        </button>
        <button type="button" className="cm-button" onClick={onStart} data-testid="intro-start">
          {resume ? `Continue at ${formatShortDate(resume.date)}` : 'Start reading'}{' '}
          <span aria-hidden="true">›</span>
        </button>
      </nav>
      <div className="book" data-layout={spread ? 'spread' : 'single'}>
        <div className="book__cover">
          <div className="book__block" data-testid="journal-intro">
            <div className="book__scroll">
              <section className="book__page book__page--left intro" aria-labelledby="intro-author">
                <p className="diary-label">The author</p>
                {writer.portrait && (
                  <figure className="intro__portrait">
                    <img
                      className="intro__face"
                      src={`${import.meta.env.BASE_URL}${writer.portrait}`}
                      alt={`Pencil sketch of ${writer.name}`}
                    />
                    <figcaption className="diary-credit">
                      AI-redrawn pencil portrait.
                      {portraitSource && (
                        <>
                          {' '}
                          <a href={portraitSource.copy}>{portraitSource.source}</a>
                        </>
                      )}
                    </figcaption>
                  </figure>
                )}
                <h3 id="intro-author" ref={headingRef} tabIndex={-1} className="diary-page__date">
                  {writer.name}
                </h3>
                <p className="intro__role">
                  {writer.lifespan} · {writer.role}
                </p>
                {writer.bio.map((p, i) => (
                  <p key={i} className="intro__text">
                    {p}
                  </p>
                ))}
              </section>
              <section className="book__page book__page--right intro" aria-labelledby="intro-book">
                <p className="diary-label">{letters ? 'These letters' : 'This journal'}</p>
                <h3 id="intro-book" className="intro__title">
                  {journal.title}
                </h3>
                {(journal.about ?? [journal.summary]).map((p, i) => (
                  <p key={i} className="intro__text">
                    {p}
                  </p>
                ))}
                {journal.manuscript && (
                  <p className="intro__text">
                    <strong>The manuscript.</strong> {journal.manuscript}
                  </p>
                )}
                <p className="diary-note">
                  {journal.entryCount}{' '}
                  {letters
                    ? journal.entryCount === 1
                      ? 'letter'
                      : 'letters'
                    : journal.entryCount === 1
                      ? 'entry'
                      : 'entries'}{' '}
                  transcribed, from {journal.pageCount}
                  {journal.imageCount ? ` of ${journal.imageCount}` : ''} pages.{' '}
                  {journal.callNumber}.
                </p>
                <p className="diary-note">
                  The words are the writer’s own, with the language and attitudes of the time. The
                  transcription is a draft and has not yet been reviewed with Traditional Owners.
                </p>
                <p className="diary-note">
                  The pencil pictures beside the entries are AI-generated: imagined scenes, some
                  with a little movement added, not records of what was there.
                </p>
                <button type="button" className="cm-button intro__start" onClick={onStart}>
                  {resume ? `Continue at ${formatShortDate(resume.date)}` : 'Start reading'}{' '}
                  <span aria-hidden="true">›</span>
                </button>
              </section>
            </div>
            <div className="book__spine" aria-hidden="true" />
          </div>
        </div>
      </div>
    </>
  );
}

function ReadingNotice() {
  return (
    <>
      <p>
        These journals and letters were written by colonial officials and settlers. They use the
        language and attitudes of their time, which are offensive today, and they describe
        Aboriginal people and cultural practices from an outsider’s point of view.
      </p>
      <p>
        Aboriginal and Torres Strait Islander readers are advised that the records name and describe
        people who have died.
      </p>
      <p>
        The transcriptions are a machine-assisted draft and have not yet been reviewed with
        Traditional Owners. Names and words in language are the least certain readings.
      </p>
    </>
  );
}

export function Diary({ projectLinks }: { projectLinks?: ReactNode }) {
  const journal = useAppStore((s) => s.journal);
  const selectedEntryId = useAppStore((s) => s.selectedEntryId);
  const placeFilter = useAppStore((s) => s.journalPlaceFilter);
  const reducedMotion = useAppStore((s) => s.reducedMotion);
  const { selectEntry, showShelf, setJournalPlaceFilter } = useAppStore.getState();
  const reader = useAppStore((s) => s.view === 'reader');
  const wide = useMediaQuery(SPREAD_QUERY);
  const readerWide = useMediaQuery(READER_SPREAD_QUERY);
  const spread = reader ? readerWide : wide;
  const [accepted, setAccepted] = useState(readAccepted);
  const [contentsOpen, setContentsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const id = useId();

  // No entry selected: the shelf. An entry selected: its journal lies open at that entry.
  const selected = journal?.entries.find((e) => e.id === selectedEntryId) ?? null;
  const book = journal?.journals.find((j) => j.id === selected?.journalId) ?? null;
  const entries = useMemo(
    () => journal?.entries.filter((e) => e.journalId === book?.id) ?? [],
    [journal, book],
  );
  const index = selected ? entries.indexOf(selected) : -1;
  const entry = index >= 0 ? (entries[index] ?? null) : null;
  const [lastRead, setLastRead] = useState<Readonly<Record<string, string>>>({});

  // The page on show trails the selection by one page turn.
  const [shownId, setShownId] = useState<string | null>(null);
  const [turn, setTurn] = useState<Turn | null>(null);
  const shown = entries.find((e) => e.id === shownId) ?? null;
  if (!entry && !turn && shownId !== null) {
    setShownId(null); // back at the shelf: the next journal opens without a page turn
  } else if (entry && !turn && shownId !== entry.id) {
    if (!shown || reducedMotion || !accepted) {
      setShownId(entry.id);
    } else {
      setTurn({
        from: shown.id,
        to: entry.id,
        dir: index > entries.indexOf(shown) ? 'next' : 'prev',
      });
    }
  }
  useEffect(() => {
    if (!turn) return;
    playPageTurn(TURN_MS / 1000);
    const done = setTimeout(() => {
      setShownId(turn.to);
      setTurn(null);
    }, TURN_MS);
    return () => clearTimeout(done);
  }, [turn]);

  // An unknown `?j=` falls back to the shelf.
  useEffect(() => {
    if (journal && selectedEntryId && !selected) showShelf();
  }, [journal, selectedEntryId, selected, showShelf]);

  // The journal whose introduction is open (between the shelf and its first page).
  const [introId, setIntroId] = useState<string | null>(null);
  const intro = (!entry && journal?.journals.find((j) => j.id === introId)) || null;
  const resumeEntry = (j: JournalInfo) =>
    journal?.entries.find((e) => e.id === lastRead[j.id]) ?? null;
  const startReading = (j: JournalInfo) => {
    const target = resumeEntry(j) ?? journal?.entries.find((e) => e.journalId === j.id);
    setIntroId(null);
    if (target) selectEntry(target.id);
  };
  const leaveEntry = () => {
    if (book && entry) setLastRead((r) => ({ ...r, [book.id]: entry.id }));
    setContentsOpen(false);
    showShelf();
  };
  const backToShelf = () => {
    setIntroId(null);
    leaveEntry();
  };
  const backToIntro = () => {
    if (book) setIntroId(book.id);
    leaveEntry();
  };

  // A marker click narrows the contents to that place and shows them.
  const filterPlace = journal?.places.find((p) => p.id === placeFilter) ?? null;
  const listed = useMemo(
    () =>
      // A place filter (from a map pin) replaces the text search rather than narrowing it.
      filterPlace
        ? entries.filter((e) => e.placeIds.includes(filterPlace.id))
        : searchEntries(entries, query),
    [entries, query, filterPlace],
  );
  const showContents = contentsOpen || filterPlace !== null;

  const go = (to: number) => {
    const next = entries[to];
    if (next) selectEntry(next.id);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (!accepted || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target instanceof Element && e.target.closest('input, textarea, [tabindex="0"]')) return;
    if (e.key === 'ArrowLeft') go(index - 1);
    else if (e.key === 'ArrowRight') go(index + 1);
  };

  return (
    <aside
      className="diary cm-theme"
      aria-labelledby={`${id}-title`}
      onKeyDown={onKeyDown}
      data-testid="diary"
    >
      <header className="diary__header">
        <div className="diary__masthead">
          {projectLinks}
          {accepted && (
            <details className="diary-notice-link">
              <summary>Before you read</summary>
              <div className="diary-notice">
                <ReadingNotice />
              </div>
            </details>
          )}
        </div>
        {book && accepted && (
          <button
            type="button"
            className="cm-button cm-button--quiet"
            onClick={backToShelf}
            data-testid="diary-shelf"
          >
            <span aria-hidden="true">‹</span> All journals
          </button>
        )}
        {book && accepted && (
          <button
            type="button"
            className="cm-button cm-button--quiet"
            onClick={backToIntro}
            data-testid="diary-about"
          >
            About this journal
          </button>
        )}
        <div className="diary__heading">
          <h2 id={`${id}-title`} className="diary__title">
            {book && accepted ? book.title : 'Journals and letters'}
          </h2>
          <p className="diary__subtitle">
            {book && accepted
              ? `${WRITERS[book.writer].name} · ${book.callNumber}`
              : 'Colonial Australia in its writers’ own hands'}
          </p>
        </div>
        <ViewSwitch />
      </header>

      {!accepted ? (
        <div className="diary-notice" role="note" data-testid="diary-notice">
          <h3>Before you read</h3>
          <ReadingNotice />
          <button
            type="button"
            className="cm-button"
            onClick={() => {
              try {
                window.localStorage.setItem(NOTICE_STORAGE_KEY, '1');
              } catch {
                // storage blocked: the notice comes back next visit
              }
              setAccepted(true);
            }}
            data-testid="diary-accept"
          >
            Continue to the journals
          </button>
        </div>
      ) : !journal || (selectedEntryId && (!entry || !shown)) ? (
        <p className="diary-note" role="status">
          Loading the journals…
        </p>
      ) : !entry || !shown ? (
        intro ? (
          <Intro
            journal={intro}
            resume={resumeEntry(intro)}
            onStart={() => startReading(intro)}
            onBack={() => setIntroId(null)}
          />
        ) : (
          <Shelf
            journals={journal.journals}
            lastRead={lastRead}
            onOpen={(j) =>
              resumeEntry(j) || j.entryCount === 1 ? startReading(j) : setIntroId(j.id)
            }
          />
        )
      ) : (
        <>
          <nav className="diary-nav" aria-label="Journal entries">
            <button
              type="button"
              className="cm-button cm-button--quiet"
              onClick={() => go(index - 1)}
              disabled={index <= 0}
              data-testid="diary-prev"
            >
              <span aria-hidden="true">‹</span> Earlier
            </button>
            <button
              type="button"
              className="diary-nav__where"
              aria-expanded={showContents}
              aria-controls={`${id}-contents`}
              onClick={() => {
                if (showContents) setJournalPlaceFilter(null);
                setContentsOpen(!showContents);
              }}
              data-testid="diary-contents-toggle"
            >
              {book?.kind === 'letters' ? 'Letter' : 'Entry'} {index + 1} of {entries.length}{' '}
              <span aria-hidden="true">▾</span>
            </button>
            <button
              type="button"
              className="cm-button cm-button--quiet"
              onClick={() => go(index + 1)}
              disabled={index >= entries.length - 1}
              data-testid="diary-next"
            >
              Later <span aria-hidden="true">›</span>
            </button>
          </nav>

          <div id={`${id}-contents`} className="diary-contents" hidden={!showContents}>
            {!filterPlace && (
              <>
                <label className="visually-hidden" htmlFor={`${id}-search`}>
                  Search the journal
                </label>
                <input
                  id={`${id}-search`}
                  type="search"
                  className="diary-search"
                  placeholder="Search names, places, words"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  data-testid="diary-search"
                />
              </>
            )}
            {filterPlace && (
              <p className="diary-note">
                Entries that mention <q>{filterPlace.nameAsWritten}</q>.{' '}
                <button
                  type="button"
                  className="diary-link"
                  onClick={() => setJournalPlaceFilter(null)}
                >
                  Show all
                </button>
              </p>
            )}
            <ol className="diary-contents__list">
              {listed.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    aria-current={e.id === entry.id ? 'true' : undefined}
                    onClick={() => {
                      selectEntry(e.id);
                      setContentsOpen(false);
                      setJournalPlaceFilter(null);
                    }}
                    data-testid={`diary-entry-${e.id}`}
                  >
                    <span className="diary-contents__date">{formatShortDate(e.date)}</span>
                    <span className="diary-contents__gist">
                      {/* A letter's margin note is only its addressee; show how it begins instead. */}
                      {e.marginNotes[0] && !e.addressee
                        ? plainText(e.marginNotes[0])
                        : plainText(e.addressee ? e.text.replace(/^[^\n]*\d{4}\n/, '') : e.text)}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            <p className="diary-note" role="status">
              {listed.length === 0
                ? 'No entries match.'
                : filterPlace || query.trim()
                  ? `${listed.length} of ${entries.length} entries`
                  : ''}
            </p>
          </div>

          <Book shown={shown} turn={turn} spread={spread} />
        </>
      )}
    </aside>
  );
}
