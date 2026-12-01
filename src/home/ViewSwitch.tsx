import { useAppStore, type AppView } from '../store/useAppStore';

export const VIEW_LABELS: Record<AppView, string> = {
  home: 'Home',
  reader: 'Reader',
  map: 'Map',
  interactive: 'Interactive',
};
/** The map-only view has no button: closing the journal in the Interactive View gives the same. */
const ORDER: readonly AppView[] = ['home', 'reader', 'interactive'];

/** Home and the two views as one row of buttons; the current view is pressed. */
export function ViewSwitch({ className }: { className?: string }) {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  return (
    <div
      className={['view-switch', className].filter(Boolean).join(' ')}
      role="group"
      aria-label="Views"
      data-testid="view-switch"
    >
      {ORDER.map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === view}
          onClick={() => setView(v)}
          data-testid={`view-${v}`}
        >
          {VIEW_LABELS[v]}
          {v !== 'home' && <span className="visually-hidden"> View</span>}
        </button>
      ))}
    </div>
  );
}
