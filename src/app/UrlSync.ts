// URL state per docs/contracts.md: `?n=<Nation.id>`, `?l=imagery,labels` (enabled layers; omitted =
// defaults), `?x=1.5` (exaggeration; omitted = default), `?t=14.5` (sun hour; omitted = default
// light), `?j=<JournalEntry.id>` (WS10 diary entry). Read once on boot; written back with `history.replaceState`, debounced 300 ms. Unknown
// params are preserved.
import {
  APP_VIEWS,
  DEFAULT_LAYERS,
  EXAGGERATION_DEFAULT,
  clampExaggeration,
  clampSunHour,
  type AppState,
  type AppView,
  type useAppStore,
} from '../store/useAppStore';
import type { Nation } from '../types/nation';

type Layers = AppState['layers'];
type LayerKey = keyof Layers;

export const LAYER_KEYS: readonly LayerKey[] = [
  'imagery',
  'labels',
  'hillshade',
  'relief',
  'contours',
];
export const URL_WRITE_DEBOUNCE_MS = 300;

export interface UrlState {
  /** Requested nation id; validity is checked against the loaded nations later. */
  n: string | null;
  /** Enabled layers, or null when `?l` is absent or names no known layer. */
  layers: Layers | null;
  /** Clamped exaggeration, or null when `?x` is absent or not a number. */
  exaggeration: number | null;
  /** Clamped sun hour (5–19), or null when `?t` is absent or not a number (= default light). */
  sunHour: number | null;
  /** Requested journal entry id (WS10); checked against the loaded journal later. */
  j: string | null;
  /** `?v=home|reader|map|interactive`, or null when absent or unknown. */
  view: AppView | null;
}

export interface UrlWritable {
  selectedId: string | null;
  /** WS10: `?j=<JournalEntry.id>`. Optional so callers without a journal need not pass it. */
  selectedEntryId?: string | null;
  /** `?v=`; the home page has no param. Optional for the same reason. */
  view?: AppView;
  layers: Layers;
  exaggeration: number;
  sunHour: number | null;
}

/** Pure: parse a `location.search` string. */
export function parseUrlState(search: string): UrlState {
  const p = new URLSearchParams(search);

  const n = p.get('n')?.trim() || null;
  const j = p.get('j')?.trim() || null;
  const v = p.get('v')?.trim() as AppView | undefined;
  const view = v && APP_VIEWS.includes(v) ? v : null;

  let layers: Layers | null = null;
  const l = p.get('l');
  if (l !== null) {
    const names = l
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const known = names.filter((s): s is LayerKey => (LAYER_KEYS as string[]).includes(s));
    // `?l=` (empty) means "all layers off"; a list of only unknown names is ignored.
    if (names.length === 0 || known.length > 0) {
      layers = { imagery: false, labels: false, hillshade: false, relief: false, contours: false };
      for (const k of known) layers[k] = true;
    }
  }

  let exaggeration: number | null = null;
  const x = p.get('x');
  if (x !== null && x.trim() !== '' && Number.isFinite(Number(x))) {
    exaggeration = clampExaggeration(Number(x));
  }

  let sunHour: number | null = null;
  const t = p.get('t');
  if (t !== null && t.trim() !== '' && Number.isFinite(Number(t))) {
    sunHour = clampSunHour(Number(t));
  }

  return { n, layers, exaggeration, sunHour, j, view };
}

const sameLayers = (a: Layers, b: Layers) => LAYER_KEYS.every((k) => a[k] === b[k]);
const roundX = (x: number) => Math.round(x * 10) / 10;
/** Quarter hours, like the slider's step. */
const roundT = (t: number) => Math.round(t * 4) / 4;

/**
 * Pure: the `search` string (with leading `?`, or '' when empty) for `state`, keeping any params
 * other than n/l/x/t/j/v from `currentSearch`. Defaults are omitted so a fresh view has a clean URL.
 */
export function serialiseUrlState(state: UrlWritable, currentSearch = ''): string {
  const p = new URLSearchParams(currentSearch);
  p.delete('n');
  p.delete('l');
  p.delete('x');
  p.delete('t');
  p.delete('j');
  p.delete('v');
  if (state.selectedId) p.set('n', state.selectedId);
  if (state.selectedEntryId) p.set('j', state.selectedEntryId);
  if (state.view && state.view !== 'home') p.set('v', state.view);
  if (!sameLayers(state.layers, DEFAULT_LAYERS)) {
    p.set('l', LAYER_KEYS.filter((k) => state.layers[k]).join(','));
  }
  if (roundX(state.exaggeration) !== roundX(EXAGGERATION_DEFAULT)) {
    p.set('x', String(roundX(state.exaggeration)));
  }
  if (state.sunHour !== null) p.set('t', String(roundT(state.sunHour)));
  const s = p.toString().replace(/%2C/gi, ',');
  return s ? `?${s}` : '';
}

/** Pure: the id to select on boot, or null if the URL's id is not a loaded nation. */
export function resolveBootSelection(n: string | null, nations: readonly Nation[]): string | null {
  if (!n) return null;
  return nations.some((nation) => nation.id === n) ? n : null;
}

type Store = Pick<typeof useAppStore, 'getState' | 'setState' | 'subscribe'>;

/**
 * Boot step 1 (before the map is created, so the first style already reflects the URL): apply
 * `?l`, `?x` and `?t` to the store. Returns the requested nation id, which the caller selects once
 * nations have loaded (via `resolveBootSelection`).
 */
export function applyUrlToStore(store: Store, search: string): string | null {
  const url = parseUrlState(search);
  const patch: Partial<UrlWritable> = {};
  if (url.layers) patch.layers = url.layers;
  if (url.exaggeration !== null) patch.exaggeration = url.exaggeration;
  if (url.sunHour !== null) patch.sunHour = url.sunHour;
  if (Object.keys(patch).length) store.setState(patch);
  // `?j=` opens the diary straight away (it shows a loading state); App drops an unknown id once
  // the journal has loaded. A journal entry wins over `?n=`: one selection at a time.
  // The reader is the only view without a map; otherwise the journal opens beside it.
  if (url.j) {
    store.setState({
      selectedEntryId: url.j,
      diaryOpen: true,
      view: url.view === 'reader' ? 'reader' : 'interactive',
    });
    return null;
  }
  if (url.view) {
    store.setState({
      view: url.view,
      diaryOpen: url.view === 'reader' || url.view === 'interactive',
    });
    return url.view === 'map' ? url.n : null;
  }
  // A shared `?n=` link goes straight to the map, not the home page.
  if (url.n) store.setState({ view: 'map', diaryOpen: false });
  return url.n;
}

/**
 * Boot step 3 (after the deep-linked selection, if any, has been resolved): mirror store changes
 * into the URL. Starting earlier would drop `?n=` before nations load. Returns a stop function.
 */
export function startUrlWriter(
  store: Store,
  win: Pick<Window, 'location' | 'history' | 'setTimeout' | 'clearTimeout'> = window,
  delay = URL_WRITE_DEBOUNCE_MS,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const write = () => {
    timer = undefined;
    const { pathname, search, hash } = win.location;
    const next = serialiseUrlState(store.getState(), search);
    if (next !== search) win.history.replaceState(win.history.state, '', pathname + next + hash);
  };
  const unsubscribe = store.subscribe((s, prev) => {
    if (
      s.selectedId === prev.selectedId &&
      s.selectedEntryId === prev.selectedEntryId &&
      s.view === prev.view &&
      s.layers === prev.layers &&
      s.exaggeration === prev.exaggeration &&
      s.sunHour === prev.sunHour
    ) {
      return;
    }
    if (timer !== undefined) win.clearTimeout(timer);
    timer = win.setTimeout(write, delay);
  });
  // Sync once now, so e.g. an unknown `?n=` is cleared after boot.
  write();
  return () => {
    unsubscribe();
    if (timer !== undefined) win.clearTimeout(timer);
  };
}
