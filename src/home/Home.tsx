// The home page: the project's name, what it is, and the three ways into it.
import type { ReactNode } from 'react';
import type { AppView } from '../store/useAppStore';
import './home.css';

export const PROJECT_NAME = 'Palimpsest';
export const PROJECT_TAGLINE = 'Old ink; Older country';

type Choice = Exclude<AppView, 'home'>;

const icon = (children: ReactNode) => (
  <svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true" focusable="false">
    <g
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {children}
    </g>
  </svg>
);

const BOOK = (
  <>
    <path d="M24 13c-4-3-10-4-17-3v26c7-1 13 0 17 3 4-3 10-4 17-3V10c-7-1-13 0-17 3Z" />
    <path d="M24 13v26M12 18h7M12 23h7M12 28h7M29 18h7M29 23h7" />
  </>
);
const MAP = (
  <>
    <path d="M7 12l11-4 12 4 11-4v28l-11 4-12-4-11 4Z" />
    <path d="M18 8v28M30 12v28" />
    <path d="M24 19a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z" />
  </>
);
const BOTH = (
  <>
    <path d="M5 11h17v26H5ZM26 11h17v26H26Z" />
    <path d="M9 17h9M9 22h9M9 27h6" />
    <path d="M30 31l4-7 3 4 2-3 3 6" />
    <path d="M22 24h4" />
  </>
);

const VIEWS: { view: Choice; title: string; text: string; art: ReactNode }[] = [
  {
    view: 'reader',
    title: 'Reader View',
    text: 'The journal on its own, full screen. The transcript is on the left page; the pencil illustrations and the original manuscript pages are on the right.',
    art: icon(BOOK),
  },
  {
    view: 'map',
    title: 'Map View',
    text: 'The 3D map of Australia, full screen, marked with the places the journals mention and the nations and language groups of each Country.',
    art: icon(MAP),
  },
  {
    view: 'interactive',
    title: 'Interactive View',
    text: 'The journal and the map side by side. Turn a page and the map flies to where it was written.',
    art: icon(BOTH),
  },
];

export function Home({ onChoose }: { onChoose: (view: Choice) => void }) {
  return (
    <main className="home" data-testid="home">
      <header className="home__hero">
        <p className="home__kicker">
          Journals of the Port Phillip Aboriginal Protectorate, from 1839
        </p>
        <h1 className="home__title" aria-label={`${PROJECT_NAME}: ${PROJECT_TAGLINE}`}>
          <span className="home__ghost" aria-hidden="true">
            Older country
          </span>
          <span aria-hidden="true">{PROJECT_NAME}</span>
        </h1>
        <p className="home__tagline" aria-hidden="true">
          {PROJECT_TAGLINE}
        </p>
        <p className="home__lede">
          A palimpsest is a page that has been written on, scraped back and written over, with the
          older marks still showing through. These are the journals colonial officials kept at Port
          Phillip, read against the far older Country they were written on.
        </p>
      </header>

      <figure className="home__art">
        <img
          src={`${import.meta.env.BASE_URL}images/home/palimpsest.webp`}
          alt="An aged manuscript spread: rows of faded brown handwriting with a pencil drawing of a river winding through gum trees and plains showing through it."
          width={1600}
          height={1066}
        />
        <figcaption>Illustration, AI-generated. An imagined page, not a record.</figcaption>
      </figure>

      <nav className="home__views" aria-label="Choose a view">
        {VIEWS.map((v) => (
          <button
            key={v.view}
            type="button"
            className="home-view"
            onClick={() => onChoose(v.view)}
            data-testid={`home-${v.view}`}
          >
            <span className="home-view__art">{v.art}</span>
            <strong className="home-view__title">{v.title}</strong>
            <span className="home-view__text">{v.text}</span>
            <span className="home-view__go">
              Open <span aria-hidden="true">→</span>
            </span>
          </button>
        ))}
      </nav>

      <footer className="home__foot">
        <p>
          We acknowledge the Traditional Custodians of Country throughout Australia and their
          continuing connection to land, waters, sky and culture, and pay our respects to Elders
          past and present.
        </p>
        <p>
          The journals use the language and attitudes of their time and name people who have died.
          The transcriptions are a draft, not yet reviewed with Traditional Owners.
        </p>
      </footer>
    </main>
  );
}
