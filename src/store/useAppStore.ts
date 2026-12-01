import { create } from 'zustand';
import { NO_FILTER, type JournalFilter } from '../journal/writers';
import type { JournalsFile } from '../types/journal';
import type { Nation } from '../types/nation';

/** Which screen is showing: the home page, or one of the three views it offers. */
export type AppView = 'home' | 'reader' | 'map' | 'interactive';
export const APP_VIEWS: readonly AppView[] = ['home', 'reader', 'map', 'interactive'];

/** `localStorage`: a view to start in instead of the home page when the URL names none. */
export const START_VIEW_KEY = 'country-map:start-view';
/** `localStorage`: "open" when the visitor left the nations list showing in the Map View. */
export const NATIONS_PANEL_KEY = 'country-map:nations-panel';

function readStored(key: string): string | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** The view to open when the URL does not say: the home page, unless one was stored. */
export function startView(): AppView {
  const v = readStored(START_VIEW_KEY) as AppView | null;
  return v && APP_VIEWS.includes(v) ? v : 'home';
}

// Shape is the contract in docs/contracts.md. WS0 skeleton; WS5 maintains.
export interface AppState {
  nations: Nation[]; // loaded once
  selectedId: string | null;
  hoveredId: string | null;
  cameraState: 'idle' | 'flying';
  query: string; // search text
  stateFilter: Nation['modern']['stateCode'] | 'ALL';
  layers: {
    imagery: boolean;
    labels: boolean;
    hillshade: boolean;
    relief: boolean;
    contours: boolean;
  };
  exaggeration: number; // 1.0–2.5, default 1.5
  reducedMotion: boolean; // from matchMedia
  sunHour: number | null; // Phase 3 (WS7): local solar time 5–19 lighting the terrain; null = fixed default light
  tour: TourState; // Phase 3 (WS9)
  /** Home page, Reader View (journal only), Map View (map only) or Interactive View (both). */
  view: AppView;
  /** Map View: the nations list is showing beside the map (remembered between visits). */
  nationsPanelOpen: boolean;
  /** Interactive View: the journal is showing beside the map (false: slid away, map only). */
  journalPanelOpen: boolean;
  setView(v: AppView): void;
  toggleJournalPanel(): void;
  /** The home page's Map View: the Interactive View with the journal slid away. */
  openMapOnly(): void;
  toggleNationsPanel(): void;
  // WS10 — Protector journals (docs/workstreams/WS10-journal-diary.md).
  journal: JournalsFile | null; // loaded once, after the nations
  diaryOpen: boolean; // the journal is on screen: true in the Reader and Interactive views
  selectedEntryId: string | null; // JournalEntry.id, used in URL ?j=
  focusedPlaceId: string | null; // a place of the selected entry the reader asked to see
  journalPlaceFilter: string | null; // contents list narrowed to one place (marker click)
  showJournalLayer: boolean; // journal place markers on the map
  /** Which authors' journals the shelf lists and the map pins. */
  journalFilter: JournalFilter;
  setJournalFilter(f: Partial<JournalFilter>): void;
  /** Opens the journal at `id` (in the Interactive View unless the Reader View is showing). */
  selectEntry(id: string): void;
  /** Back to the shelf of journals: the diary stays open with no entry selected. */
  showShelf(): void;
  closeDiary(): void;
  focusPlace(id: string | null): void;
  setJournalPlaceFilter(id: string | null): void;
  toggleJournalLayer(): void;
  select(id: string | null): void;
  setHovered(id: string | null): void;
  setCameraState(s: AppState['cameraState']): void;
  setQuery(q: string): void;
  setStateFilter(f: AppState['stateFilter']): void;
  toggleLayer(k: keyof AppState['layers']): void;
  setExaggeration(n: number): void;
  setSunHour(h: number | null): void;
  setTour(t: Partial<TourState>): void;
}

/** Guided tour (WS9): `index` points into the tour's stop list. */
export interface TourState {
  status: 'off' | 'playing' | 'paused';
  index: number;
}

/** Not part of the contract: one-time setter used by the app shell after `loadNations()`. */
export interface AppActions {
  setNations(nations: Nation[]): void;
  setJournal(journal: JournalsFile): void;
}

export const EXAGGERATION_MIN = 1.0;
export const EXAGGERATION_MAX = 2.5;
export const EXAGGERATION_DEFAULT = 1.5;

export const DEFAULT_LAYERS: AppState['layers'] = {
  imagery: true,
  labels: true,
  hillshade: true,
  relief: false,
  contours: false,
};

export const SUN_HOUR_MIN = 5;
export const SUN_HOUR_MAX = 19;
export const TOUR_OFF: TourState = { status: 'off', index: 0 };

/** Clamps to SUN_HOUR_MIN–SUN_HOUR_MAX; null (and non-finite input) means the fixed default light. */
export function clampSunHour(h: number | null): number | null {
  if (h === null || !Number.isFinite(h)) return null;
  return Math.min(SUN_HOUR_MAX, Math.max(SUN_HOUR_MIN, h));
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function clampExaggeration(n: number): number {
  if (!Number.isFinite(n)) return EXAGGERATION_DEFAULT;
  return Math.min(EXAGGERATION_MAX, Math.max(EXAGGERATION_MIN, n));
}

export const useAppStore = create<AppState & AppActions>()((set) => ({
  nations: [],
  selectedId: null,
  hoveredId: null,
  cameraState: 'idle',
  query: '',
  stateFilter: 'ALL',
  layers: { ...DEFAULT_LAYERS },
  exaggeration: EXAGGERATION_DEFAULT,
  reducedMotion: prefersReducedMotion(),
  sunHour: null,
  tour: { ...TOUR_OFF },
  view: startView(),
  nationsPanelOpen: readStored(NATIONS_PANEL_KEY) === 'open',
  setView: (view) =>
    set((s) => {
      const diaryOpen = view === 'reader' || view === 'interactive';
      return {
        view,
        diaryOpen,
        journalPanelOpen: true,
        // The journal views show one thing at a time; the map-only view drops the open entry.
        ...(diaryOpen ? { selectedId: null } : {}),
        ...(view === 'map' || view === 'home'
          ? { focusedPlaceId: null, journalPlaceFilter: null }
          : {}),
        ...(view === 'map' ? { selectedEntryId: null } : {}),
        ...(s.tour.status !== 'off' && view !== 'map' ? { tour: { ...TOUR_OFF } } : {}),
      };
    }),
  journalPanelOpen: true,
  toggleJournalPanel: () => set((s) => ({ journalPanelOpen: !s.journalPanelOpen })),
  openMapOnly: () => {
    useAppStore.getState().setView('interactive');
    set({ journalPanelOpen: false });
  },
  toggleNationsPanel: () =>
    set((s) => {
      const nationsPanelOpen = !s.nationsPanelOpen;
      try {
        window.localStorage.setItem(NATIONS_PANEL_KEY, nationsPanelOpen ? 'open' : 'closed');
      } catch {
        // storage blocked: the choice lasts for this visit only
      }
      return { nationsPanelOpen };
    }),
  journal: null,
  diaryOpen: false,
  selectedEntryId: null,
  focusedPlaceId: null,
  journalPlaceFilter: null,
  showJournalLayer: true,
  journalFilter: { ...NO_FILTER },
  setJournalFilter: (f) => set((s) => ({ journalFilter: { ...s.journalFilter, ...f } })),

  setJournal: (journal) => set({ journal }),
  selectEntry: (selectedEntryId) =>
    set((s) => ({
      selectedEntryId,
      view: s.view === 'reader' ? 'reader' : 'interactive',
      diaryOpen: true,
      journalPanelOpen: true,
      focusedPlaceId: null,
      selectedId: null,
    })),
  showShelf: () =>
    set((s) => ({
      view: s.view === 'reader' ? 'reader' : 'interactive',
      diaryOpen: true,
      journalPanelOpen: true,
      selectedEntryId: null,
      focusedPlaceId: null,
      journalPlaceFilter: null,
    })),
  closeDiary: () =>
    set((s) => ({
      view: s.view === 'home' ? 'home' : 'map',
      diaryOpen: false,
      selectedEntryId: null,
      focusedPlaceId: null,
      journalPlaceFilter: null,
    })),
  focusPlace: (focusedPlaceId) => set({ focusedPlaceId }),
  setJournalPlaceFilter: (journalPlaceFilter) => set({ journalPlaceFilter }),
  toggleJournalLayer: () => set((s) => ({ showJournalLayer: !s.showJournalLayer })),
  setNations: (nations) => set({ nations }),
  select: (selectedId) => set({ selectedId }),
  setHovered: (hoveredId) => set({ hoveredId }),
  setCameraState: (cameraState) => set({ cameraState }),
  setQuery: (query) => set({ query }),
  setStateFilter: (stateFilter) => set({ stateFilter }),
  toggleLayer: (k) => set((s) => ({ layers: { ...s.layers, [k]: !s.layers[k] } })),
  setExaggeration: (n) => set({ exaggeration: clampExaggeration(n) }),
  setSunHour: (h) => set({ sunHour: clampSunHour(h) }),
  setTour: (t) => set((s) => ({ tour: { ...s.tour, ...t } })),
}));

// Keep reducedMotion in sync if the OS setting changes while the app is open.
if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  window
    .matchMedia('(prefers-reduced-motion: reduce)')
    .addEventListener('change', (e) => useAppStore.setState({ reducedMotion: e.matches }));
}
