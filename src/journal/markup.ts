// Pure helpers for showing a diplomatic transcription: marker tokens, dates, search and Country.
import { greatCircleKm } from '../map/controller/choreography';
import type { JournalEntry, JournalPlace } from '../types/journal';
import type { Nation } from '../types/nation';

export { plainText, reflow, tokenise, type Token } from './tokens';
import { plainText } from './tokens';

const DAY_MONTH = new Intl.DateTimeFormat('en-AU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const FULL = new Intl.DateTimeFormat('en-AU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const LONG = new Intl.DateTimeFormat('en-AU', { dateStyle: 'long', timeZone: 'UTC' });
const SHORT = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const at = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** "Thursday 24 January 1839"; a range reads "Thursday 17 January – Friday 18 January 1839". */
export function formatEntryDate(date: string, includeWeekday = true): string {
  const [start = '', end] = date.split('/');
  if (!includeWeekday) return end ? LONG.formatRange(at(start), at(end)) : LONG.format(at(start));
  const clean = (s: string) => s.replace(',', '');
  if (!end) return clean(FULL.format(at(start)));
  return `${clean(DAY_MONTH.format(at(start)))} – ${clean(FULL.format(at(end)))}`;
}

/** "24 Jan 1839" / "17–18 Jan 1839", for the contents list. */
export function formatShortDate(date: string): string {
  const [start = '', end] = date.split('/');
  const year = start.slice(0, 4);
  if (!end) return `${SHORT.format(at(start))} ${year}`;
  return `${at(start).getUTCDate()}–${SHORT.format(at(end))} ${year}`;
}

/** Case-insensitive search over an entry's words, notes and the names in it. Empty query = all. */
export function searchEntries(entries: readonly JournalEntry[], query: string): JournalEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...entries];
  return entries.filter((e) =>
    [e.text, ...e.marginNotes, ...e.footnotes, ...e.people, e.dateAsWritten]
      .map(plainText)
      .join(' ')
      .toLowerCase()
      .includes(q),
  );
}

/** A nation point only counts as "near" a journal place within this distance. */
export const NEAR_NATION_KM = 60;

/**
 * The closest AUSTLANG point in the app's data to a place, or null when none lies within
 * NEAR_NATION_KM. Regional places get no answer: a point 60 km from "Port Phillip" says nothing.
 */
export function nearestNation(
  place: Pick<JournalPlace, 'lngLat' | 'precision'>,
  nations: readonly Nation[],
): { nation: Nation; km: number } | null {
  if (place.precision === 'regional') return null;
  let best: { nation: Nation; km: number } | null = null;
  for (const nation of nations) {
    const km = greatCircleKm(place.lngLat, [nation.lng, nation.lat]);
    if (km <= NEAR_NATION_KM && (!best || km < best.km)) best = { nation, km };
  }
  return best;
}

/** Camera for a place: closer the better it is located. */
export function placeView(place: Pick<JournalPlace, 'precision'>) {
  const zoom = place.precision === 'regional' ? 9.5 : place.precision === 'exact' ? 13 : 12.8;
  return { zoom, pitch: 55, bearing: -18 };
}
