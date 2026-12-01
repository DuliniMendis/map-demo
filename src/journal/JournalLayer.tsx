// WS10 — journal places on the map: a book-shaped pin per place (DOM markers, so each is a real
// button for keyboards and screen readers) and the flight to the selected entry's place.
import * as maplibregl from 'maplibre-gl';
import { useEffect, useMemo, useRef } from 'react';
import { greatCircleKm } from '../map/controller/choreography';
import type { MapController } from '../map/controller/MapController';
import { useAppStore } from '../store/useAppStore';
import type { JournalPlace, JournalWriter, JournalsFile } from '../types/journal';
import { placeView } from './markup';
import { NO_FILTER, WRITERS, matchesFilter, type JournalFilter } from './writers';

const BOOK_SVG =
  '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
  '<path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
  '<path d="M12 6.5V19.5" stroke="currentColor" stroke-width="1.8"/></svg>';

/** Places that at least one entry mentions, with how many entries do. */
export function usedPlaces(
  journal: JournalsFile,
  filter: JournalFilter = NO_FILTER,
  alwaysJournalId: string | null = null,
): { place: JournalPlace; count: number; writer: JournalWriter }[] {
  // Journals the filter lets through, plus the one lying open (a link can open any journal).
  const ids = new Set(journal.journals.filter((j) => matchesFilter(j, filter)).map((j) => j.id));
  if (alwaysJournalId) ids.add(alwaysJournalId);
  const entries = journal.entries.filter((e) => ids.has(e.journalId));
  return journal.places
    .map((place) => {
      const here = entries.filter((e) => e.placeIds.includes(place.id));
      // A place takes the colour and face of whoever wrote most about it.
      const tally = new Map<JournalWriter, number>();
      for (const e of here) tally.set(e.writer, (tally.get(e.writer) ?? 0) + 1);
      const writer = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'thomas';
      return { place, count: here.length, writer };
    })
    .filter((p) => p.count > 0);
}

/** Below this zoom, places close together would stack into one unusable pile of pins. */
export const DECLUTTER_ZOOM = 10;
const DECLUTTER_KM = 250;

/** Ids of the places that keep their pin when zoomed out: the first of each group within 250 km. */
export function farZoomPlaces(places: readonly JournalPlace[]): Set<string> {
  const kept: JournalPlace[] = [];
  // Regions (and places named only in passing, like Sydney) never stand for a cluster.
  const located = places.filter((x) => x.precision !== 'regional');
  // With nothing better located (a filter can leave only regions), the regions stand in.
  for (const p of located.length ? located : places) {
    if (kept.every((k) => greatCircleKm(k.lngLat, p.lngLat) > DECLUTTER_KM)) kept.push(p);
  }
  return new Set(kept.map((p) => p.id));
}

export function markerLabel(place: JournalPlace, count: number): string {
  const today = place.nameToday ? ` (${place.nameToday})` : '';
  return `Journal place: ${place.nameAsWritten}${today}. ${count} ${count === 1 ? 'entry' : 'entries'}.`;
}

/** The place whose pin was just clicked: the camera centres on it at the zoom the visitor is at. */
let clickedPlaceId: string | null = null;

function onMarkerClick(placeId: string) {
  const s = useAppStore.getState();
  const entries = s.journal?.entries ?? [];
  const current = entries.find((e) => e.id === s.selectedEntryId);
  // Stay on the open entry when it mentions this place; otherwise open the first one that does.
  const target = current?.placeIds.includes(placeId)
    ? current
    : entries.find((e) => e.placeIds.includes(placeId));
  if (!target) return;
  clickedPlaceId = placeId;
  s.selectEntry(target.id);
  s.focusPlace(placeId);
  s.setJournalPlaceFilter(placeId);
}

export interface JournalLayerProps {
  map: maplibregl.Map | null;
  controller: MapController | null;
}

export function JournalLayer({ map, controller }: JournalLayerProps) {
  const journal = useAppStore((s) => s.journal);
  const show = useAppStore((s) => s.showJournalLayer);
  const selectedEntryId = useAppStore((s) => s.selectedEntryId);
  const focusedPlaceId = useAppStore((s) => s.focusedPlaceId);

  const entry = useMemo(
    () => journal?.entries.find((e) => e.id === selectedEntryId) ?? null,
    [journal, selectedEntryId],
  );
  const filter = useAppStore((s) => s.journalFilter);
  const openJournalId = entry?.journalId ?? null;
  const targetId = entry
    ? focusedPlaceId && entry.placeIds.includes(focusedPlaceId)
      ? focusedPlaceId
      : (entry.placeIds[0] ?? null)
    : null;

  // Markers.
  useEffect(() => {
    if (!map || !journal || !show) return;
    const used = usedPlaces(journal, filter, openJournalId);
    // The place with the most entries stands for its region when zoomed out.
    const kept = farZoomPlaces([...used].sort((a, b) => b.count - a.count).map((u) => u.place));
    const markers = used.map(({ place, count, writer }) => {
      const author = WRITERS[writer];
      const el = document.createElement('div');
      el.className = 'journal-pin';
      el.dataset.testid = `journal-pin-${place.id}`;
      el.dataset.placeId = place.id;
      el.dataset.writer = writer;
      if (!kept.has(place.id)) el.classList.add('journal-pin--near-only');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'journal-pin__button';
      button.setAttribute('aria-label', `${markerLabel(place, count)} By ${author.name}.`);
      if (author.portrait) {
        // The author's face, with a small book to say what the pin is.
        const face = document.createElement('img');
        face.className = 'journal-pin__face';
        face.src = `${import.meta.env.BASE_URL}${author.portrait}`;
        face.alt = '';
        const badge = document.createElement('span');
        badge.className = 'journal-pin__badge';
        badge.innerHTML = BOOK_SVG;
        button.append(face, badge);
      } else {
        button.innerHTML = BOOK_SVG;
      }
      button.addEventListener('click', (e) => {
        e.stopPropagation();
        onMarkerClick(place.id);
      });
      const name = document.createElement('span');
      name.className = 'journal-pin__name';
      name.setAttribute('aria-hidden', 'true');
      name.textContent = place.nameToday ?? place.nameAsWritten;
      // Zoomed out, where pins stand for a whole cluster of places, say what they are.
      const far = document.createElement('span');
      far.className = 'journal-pin__far';
      far.setAttribute('aria-hidden', 'true');
      far.textContent = 'Journal';
      el.append(button, name, far);
      return new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat(place.lngLat)
        .addTo(map);
    });
    const container = map.getContainer();
    const onZoom = () => {
      container.toggleAttribute('data-journal-far', map.getZoom() < DECLUTTER_ZOOM);
    };
    onZoom();
    map.on('zoom', onZoom);
    return () => {
      map.off('zoom', onZoom);
      container.removeAttribute('data-journal-far');
      for (const m of markers) m.remove();
    };
  }, [map, journal, show, filter, openJournalId]);

  // Which pins belong to the open entry, and which one the camera is on.
  useEffect(() => {
    if (!map) return;
    const pins = map.getContainer().querySelectorAll<HTMLElement>('.journal-pin');
    for (const el of pins) {
      const id = el.dataset.placeId ?? '';
      el.setAttribute('data-active', String(Boolean(entry?.placeIds.includes(id))));
      el.setAttribute('data-target', String(id === targetId));
    }
  }, [entry, targetId, map, journal, show, filter, openJournalId]);

  // Fly to the entry's place. The first flight (a `?j=` deep link) waits for the overview to settle.
  const firstFlight = useRef(true);
  useEffect(() => {
    const place = journal?.places.find((p) => p.id === targetId);
    if (!map || !controller || !place) return;
    let cancelled = false;
    // A pin clicked on the map keeps the zoom; turning a page flies to the place.
    const keepZoom = clickedPlaceId === place.id;
    clickedPlaceId = null;
    const fly = () => {
      if (cancelled) return;
      if (keepZoom) {
        controller
          .panToPoint(place.id, { lng: place.lngLat[0], lat: place.lngLat[1] })
          .catch(() => undefined);
        return;
      }
      controller
        .flyToPoint(place.id, {
          lng: place.lngLat[0],
          lat: place.lngLat[1],
          view: placeView(place),
        })
        .catch(() => undefined);
    };
    if (firstFlight.current && (!map.loaded() || map.isMoving())) {
      useAppStore.getState().setCameraState('flying');
      void map.once('idle').then(fly);
    } else {
      fly();
    }
    firstFlight.current = false;
    return () => {
      cancelled = true;
    };
    // selectedEntryId: moving between entries at the same place still re-centres the camera.
  }, [map, controller, journal, targetId, selectedEntryId]);

  return null;
}
