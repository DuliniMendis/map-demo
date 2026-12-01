// Who wrote the journals, and the filter the shelf and the map share.
import type { JournalInfo, JournalWriter } from '../types/journal';

export interface Writer {
  name: string;
  role: string;
  /** This author's colour on the map pins, the filter and the book covers. */
  color: string;
  /** Years of birth and death. */
  lifespan: string;
  /** Who they were, in two or three short paragraphs, for the introduction to their journals. */
  bio: string[];
  /** Pencil-sketch portrait under the site base (data/author-portraits.json says where from). */
  portrait?: string;
}

export const WRITERS: Record<JournalWriter, Writer> = {
  thomas: {
    name: 'William Thomas',
    role: 'Assistant Protector of Aborigines, Port Phillip',
    color: '#b4472a',
    lifespan: '1793–1867',
    bio: [
      'A London schoolmaster, Thomas was one of four Assistant Protectors of Aborigines appointed in England in 1838. He reached Melbourne in January 1839 with his wife and children.',
      'His district took in Port Phillip, Western Port and Gippsland, and he spent most of the next decade travelling and camping with Woi-wurrung and Boonwurrung people. When the Protectorate was abolished at the end of 1849 he stayed on as Guardian of Aborigines until his death.',
      'He wrote constantly: journals, letters, returns, word lists. They are a colonial official’s view, but they name people and places that are recorded almost nowhere else.',
    ],
    portrait: 'images/authors/thomas.webp',
  },
  robinson: {
    name: 'George Augustus Robinson',
    role: 'Chief Protector of Aborigines',
    color: '#1f6f78',
    lifespan: '1791–1866',
    bio: [
      'Robinson was Chief Protector of Aborigines at Port Phillip from 1839 until the Protectorate was abolished at the end of 1849, after a decade in Van Diemen’s Land.',
    ],
  },
  macarthur: {
    name: 'Elizabeth Macarthur',
    role: 'Settler, Sydney and Parramatta',
    color: '#7a3e8f',
    lifespan: '1766–1850',
    bio: [
      'Born in Devon, Elizabeth Veale married John Macarthur, an army officer, in 1788 and sailed with him to New South Wales with the Second Fleet, arriving in June 1790.',
      'She lived first at Sydney and then at Elizabeth Farm, Parramatta. During her husband’s long absences in England she ran the family’s farms and its merino flocks herself.',
      'Her letters home are private and observant, written for friends and family and not for officials.',
    ],
    portrait: 'images/authors/macarthur.webp',
  },
  mccrae: {
    name: 'Georgiana McCrae',
    role: 'Artist and settler, Melbourne',
    color: '#2f7d4f',
    lifespan: '1804–1890',
    bio: [
      'Born in London, a daughter of the Duke of Gordon, Georgiana Gordon trained as a painter and worked as a portrait miniaturist in Edinburgh before marrying Andrew McCrae, a lawyer, in 1830.',
      'She followed him to Port Phillip in 1841 with their sons. The family lived at Mayfield on the Yarra and later at Arthurs Seat on the Mornington Peninsula.',
      'She kept journals for years, and drew and painted the people and places around her.',
    ],
    portrait: 'images/authors/mccrae.webp',
  },
  gellibrand: {
    name: 'Joseph Tice Gellibrand',
    role: 'Lawyer, Port Phillip Association',
    color: '#2a5a9e',
    lifespan: 'c. 1792–1837',
    bio: [
      'An English lawyer, Gellibrand came to Van Diemen’s Land in 1824 as its Attorney-General and was dismissed two years later.',
      'He was a leading member of the Port Phillip Association, the investors behind John Batman’s 1835 expedition, and drew up the deeds by which the Association claimed to have bought land from Kulin leaders.',
      'In 1837 he disappeared with a companion while exploring inland from Geelong. Neither was found.',
    ],
    portrait: 'images/authors/gellibrand.webp',
  },
};

export interface JournalFilter {
  author: JournalWriter | 'all';
}
export const NO_FILTER: JournalFilter = { author: 'all' };

export const matchesFilter = (j: Pick<JournalInfo, 'writer'>, f: JournalFilter): boolean =>
  f.author === 'all' || j.writer === f.author;
