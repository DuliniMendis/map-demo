// Who wrote the journals, and the filter the shelf and the map share.
import type { JournalInfo, JournalWriter } from '../types/journal';

export interface Writer {
  name: string;
  role: string;
  /** This author's colour on the map pins, the filter and the book covers. */
  color: string;
  /** Pencil-sketch portrait under the site base (data/author-portraits.json says where from). */
  portrait?: string;
}

export const WRITERS: Record<JournalWriter, Writer> = {
  thomas: {
    name: 'William Thomas',
    role: 'Assistant Protector of Aborigines, Port Phillip',
    color: '#b4472a',
    portrait: 'images/authors/thomas.webp',
  },
  robinson: {
    name: 'George Augustus Robinson',
    role: 'Chief Protector of Aborigines',
    color: '#1f6f78',
  },
  macarthur: {
    name: 'Elizabeth Macarthur',
    role: 'Settler, Sydney and Parramatta',
    color: '#7a3e8f',
    portrait: 'images/authors/macarthur.webp',
  },
  mccrae: {
    name: 'Georgiana McCrae',
    role: 'Artist and settler, Melbourne',
    color: '#2f7d4f',
    portrait: 'images/authors/mccrae.webp',
  },
  gellibrand: {
    name: 'Joseph Tice Gellibrand',
    role: 'Lawyer, Port Phillip Association',
    color: '#2a5a9e',
    portrait: 'images/authors/gellibrand.webp',
  },
};

export type JournalKind = 'journal' | 'letters';
export const KIND_LABELS: Record<JournalKind, string> = { journal: 'Journals', letters: 'Letters' };

export interface JournalFilter {
  author: JournalWriter | 'all';
  kind: JournalKind | 'all';
}
export const NO_FILTER: JournalFilter = { author: 'all', kind: 'all' };

export const kindOf = (j: Pick<JournalInfo, 'kind'>): JournalKind =>
  j.kind === 'letters' ? 'letters' : 'journal';

export const matchesFilter = (j: Pick<JournalInfo, 'writer' | 'kind'>, f: JournalFilter): boolean =>
  (f.author === 'all' || j.writer === f.author) && (f.kind === 'all' || kindOf(j) === f.kind);
