// A first-use hint and a persistent disclosure for map gestures.
import type * as maplibregl from 'maplibre-gl';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useAppStore } from '../../store/useAppStore';
import './controls.css';

/** `localStorage` key: "1" once the hint has been dismissed. */
export const GESTURES_SEEN_KEY = 'country-map:gestures-seen';

export function hasSeenGestures(): boolean {
  try {
    return window.localStorage.getItem(GESTURES_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markGesturesSeen(): void {
  try {
    window.localStorage.setItem(GESTURES_SEEN_KEY, '1');
  } catch {
    // ignore: the hint shows again next visit
  }
}

const COARSE = '(pointer: coarse)';
function subscribeCoarse(cb: () => void) {
  if (typeof window.matchMedia !== 'function') return () => {};
  const mq = window.matchMedia(COARSE);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}
const isCoarse = () => typeof window.matchMedia === 'function' && window.matchMedia(COARSE).matches;

type HintMap = Pick<maplibregl.Map, 'getCanvasContainer'>;

interface GestureHintProps {
  map: HintMap | null;
  /** Hold the hint back (e.g. while a dialog is open). */
  suppressed: boolean;
}

export function GestureHint({ map, suppressed }: GestureHintProps) {
  const [dismissed, setDismissed] = useState(hasSeenGestures);
  const touch = useSyncExternalStore(subscribeCoarse, isCoarse, () => false);
  const visible = !dismissed && !suppressed && map !== null;

  const dismiss = () => {
    markGesturesSeen();
    setDismissed(true);
  };

  // Picking a nation or starting the tour means they're under way (and the card needs the space).
  useEffect(() => {
    if (dismissed) return;
    const engaged = (s: ReturnType<typeof useAppStore.getState>) =>
      s.selectedId !== null || s.tour.status !== 'off';
    const done = () => {
      markGesturesSeen();
      setDismissed(true);
    };
    if (engaged(useAppStore.getState())) {
      queueMicrotask(done); // e.g. a deep link that selected a nation before the map was ready
      return;
    }
    return useAppStore.subscribe((s) => {
      if (engaged(s)) done();
    });
  }, [dismissed]);

  // Using the map is the best "got it".
  useEffect(() => {
    if (!visible || !map) return;
    const el = map.getCanvasContainer();
    const onUse = () => {
      markGesturesSeen();
      setDismissed(true);
    };
    const events = ['pointerdown', 'wheel', 'touchstart', 'keydown'] as const;
    for (const e of events) el.addEventListener(e, onUse, { passive: true });
    return () => {
      for (const e of events) el.removeEventListener(e, onUse);
    };
  }, [visible, map]);

  if (!map || suppressed) return null;

  return (
    <>
      <details className="map-help">
        <summary className="btn overlay-panel">Map help</summary>
        <div className="map-help__body overlay-panel">
          <ul>
            <li>Drag to move</li>
            <li>{touch ? 'Pinch to zoom' : 'Scroll to zoom'}</li>
            <li>
              {touch
                ? 'Move two fingers up or down to tilt. Twist to turn.'
                : 'Right-drag or Ctrl + drag to tilt and turn.'}
            </li>
          </ul>
          <p>
            Keyboard: Tab to the map, then arrows move, + and − zoom, Shift + arrows tilt and turn.
          </p>
        </div>
      </details>
      {visible && (
        <div className="gesture-hint overlay-panel" data-testid="gesture-hint">
          <span>Drag to move · {touch ? 'Pinch to zoom' : 'Scroll to zoom'}</span>
          <button
            type="button"
            className="btn"
            onClick={dismiss}
            data-testid="gesture-hint-dismiss"
          >
            Got it
          </button>
        </div>
      )}
    </>
  );
}
