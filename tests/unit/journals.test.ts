import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assembleJournal, parseEntries, parsePage } from '../../scripts/lib/journals.ts';
import type { JournalAnnotations } from '../../scripts/lib/journals.ts';
import { ROOT } from '../../scripts/lib/paths.ts';
import type { JournalsFile } from '../../src/types/journal.ts';

const page = (n: number, body: string) =>
  parsePage(
    `# Page ${n}\n\nSource: MLMSS 1/vol. 1, Item 01, image ${n}.\n` +
      `Image: https://example.org/iiif/2/a%2Fb${n}.jpg/full/full/0/default.jpg\n\n---\n\n${body}\n`,
  );
const opts = { writer: 'thomas' as const, year: 1839, pageId: (i: number) => `p${i}` };

describe('parsePage', () => {
  it('reads the call number, image index and IIIF base, and keeps markers in the text', () => {
    const p = page(9, 'Journal 1839\n\nJanuary 4th — Present [del: my] Myself');
    expect(p).toMatchObject({
      callNumber: 'MLMSS 1/vol. 1, Item 01',
      imageIndex: 9,
      iiif: 'https://example.org/iiif/2/a%2Fb9.jpg',
    });
    expect(p.text).toContain('[del: my]');
  });

  it('rejects a file without a header rule', () => {
    expect(() => parsePage('no rule here')).toThrow(/---/);
  });
});

describe('parseEntries', () => {
  it('splits entries, drops the running head and dates them from month and day', () => {
    const entries = parseEntries(
      [page(9, 'Journal 1839\n\nJanuary 4th — First\nline two\n\nSunday 13 — Second')],
      opts,
    );
    expect(entries.map((e) => [e.id, e.date, e.dateAsWritten, e.text])).toEqual([
      ['thomas-1839-01-04', '1839-01-04', 'January 4th', 'First\nline two'],
      ['thomas-1839-01-13', '1839-01-13', 'Sunday 13', 'Second'],
    ]);
  });

  it('attaches margin notes and footnotes to the entry they follow', () => {
    const [a, b] = parseEntries(
      [
        page(
          9,
          'January 4th — One ✓\n\n[margin: Beside one]\n[note ✓: Under one]\n\nMonday 14 — Two\n\n' +
            '[margin, beside "two": Sketch]\n[note ✓, margin: Both]',
        ),
      ],
      opts,
    );
    expect(a.marginNotes).toEqual(['Beside one']);
    expect(a.footnotes).toEqual(['Under one']);
    expect(a.text).toBe('One ✓');
    expect(b.marginNotes).toEqual(['(beside "two") Sketch']);
    expect(b.footnotes).toEqual(['Both']);
  });

  it('joins an entry across a [cont.] page break and records both pages', () => {
    const entries = parseEntries(
      [
        page(9, 'Journal 1839\n\nTuesday 15 — their\nsu- [cont. page 10]'),
        page(
          10,
          'Journal 1839      January\n\n[cont. from page 09] Superintendent\n\n[note ✓: Late note]\n\n' +
            'Tuesday 22 — Next',
        ),
      ].map((p, i) =>
        i === 0
          ? { ...p, text: `January 4th — x\n\n${p.text.replace(/^Journal 1839\n\n/, '')}` }
          : p,
      ),
      opts,
    );
    const joined = entries[1];
    expect(joined.text).toBe('their\nsu-\n[pb: 10]\nSuperintendent');
    expect(joined.pageIds).toEqual(['p9', 'p10']);
    expect(joined.footnotes).toEqual(['Late note']);
    expect(entries[2].id).toBe('thomas-1839-01-22');
  });

  it('rolls into the next month when the day number drops, and reads a two-day heading as a range', () => {
    const entries = parseEntries(
      [page(9, 'January 4th — a\n\nThursday & Friday 18 — b\n\nTuesday 5 — c [cont. page 14]')],
      opts,
    );
    expect(entries.map((e) => e.date)).toEqual([
      '1839-01-04',
      '1839-01-17/1839-01-18',
      '1839-02-05',
    ]);
    expect(entries[1].id).toBe('thomas-1839-01-17');
    expect(entries[2].text).toBe('c\n[cont: 14]');
  });

  it('does not take a line that merely contains a dash for a new entry', () => {
    const [e] = parseEntries(
      [page(9, 'January 4th — seen at Sydney — they\n6 or 7 yrs old')],
      opts,
    );
    expect(e.text).toBe('seen at Sydney — they\n6 or 7 yrs old');
  });
});

describe('letterbooks', () => {
  const letters = { ...opts, idPrefix: 'thomas-letter' };

  it('splits on [letter: …] lines, numbering letters that share a day', () => {
    const entries = parseEntries(
      [
        page(
          1,
          '[letter: 1839-09-08 | G. A. Robinson, Chief Protector | Banks of the Yarra 8th Septr 1839]\n' +
            'Banks of the Yarra 8th Septr 1839\nSir, one\n\n[margin: To G A Robinson]\n\n' +
            '[letter: 1839-09-08 | G. A. Robinson, Chief Protector | Private]\nPrivate. two [cont. page 2]',
        ),
        page(
          2,
          '[cont. from page 1] and more\n\n' +
            '[letter: 1839-09-10 | Captain Lonsdale | 10th Septr 1839]\nSir three',
        ),
      ],
      letters,
    );
    expect(entries.map((e) => [e.id, e.date, e.addressee, e.dateAsWritten])).toEqual([
      [
        'thomas-letter-1839-09-08',
        '1839-09-08',
        'G. A. Robinson, Chief Protector',
        'Banks of the Yarra 8th Septr 1839',
      ],
      ['thomas-letter-1839-09-08-2', '1839-09-08', 'G. A. Robinson, Chief Protector', 'Private'],
      ['thomas-letter-1839-09-10', '1839-09-10', 'Captain Lonsdale', '10th Septr 1839'],
    ]);
    expect(entries[0]?.text).toBe('Banks of the Yarra 8th Septr 1839\nSir, one');
    expect(entries[0]?.marginNotes).toEqual(['To G A Robinson']);
    expect(entries[1]?.text).toBe('Private. two\n[pb: 2]\nand more');
    expect(entries[1]?.pageIds).toEqual(['p1', 'p2']);
  });

  it('the five pilot letters build with their addressee and both pages of the private letter', () => {
    const ann = JSON.parse(
      readFileSync(join(ROOT, 'data/journals/thomas-letterbook-1839.json'), 'utf8'),
    ) as JournalAnnotations;
    const dir = join(ROOT, ann.dir);
    const parsed = readdirSync(dir)
      .filter((f) => /^page-\d+\.md$/.test(f))
      .sort()
      .map((f) => parsePage(readFileSync(join(dir, f), 'utf8')));
    const built = assembleJournal(parsed, ann);
    expect(built.journal).toMatchObject({
      id: 'thomas-letters-1839',
      kind: 'letters',
      entryCount: 5,
    });
    expect(built.entries.map((e) => e.id)).toEqual([
      'thomas-letter-1839-09-08',
      'thomas-letter-1839-09-08-2',
      'thomas-letter-1839-09-10',
      'thomas-letter-1839-09-10-2',
      'thomas-letter-1839-09-10-3',
    ]);
    expect(built.entries.every((e) => e.addressee === 'G. A. Robinson, Chief Protector')).toBe(
      true,
    );
    expect(built.entries[1]?.pageIds).toEqual(['thomas-v8-i01-p001', 'thomas-v8-i01-p002']);
    expect(built.pages[0]?.iiif).toBe(
      'https://files-collection.sl.nsw.gov.au/iiif/2/8001%2F8001030.jpg',
    );
  });
});

describe('marked entries and plain image files', () => {
  it('splits on [entry: …] lines and never guesses dates inside a marked journal', () => {
    const entries = parseEntries(
      [
        page(
          72,
          '[entry: 1841-03-10/1841-03-20 | Tuesday 10th March 1841]\nTuesday 10th March 1841 —\n' +
            'Agnes came\n11th Removed all our things\n\n[entry: 1841-04-06 | April 6th 1841]\nApril 6th 1841\nRain',
        ),
      ],
      { ...opts, writer: 'mccrae' },
    );
    expect(entries.map((e) => [e.id, e.date, e.dateAsWritten])).toEqual([
      ['mccrae-1841-03-10', '1841-03-10/1841-03-20', 'Tuesday 10th March 1841'],
      ['mccrae-1841-04-06', '1841-04-06', 'April 6th 1841'],
    ]);
    expect(entries[0]?.text).toBe(
      'Tuesday 10th March 1841 —\nAgnes came\n11th Removed all our things',
    );
  });

  it('keeps a plain image address as it is, and still reads IIIF ones', () => {
    const plain = parsePage(
      '# Page\n\nSource: State Library Victoria, MS 1, image 3.\n' +
        'Image: https://example.org/delivery?dps_func=stream&dps_pid=FL1\n\n---\n\ntext',
    );
    expect(plain).toMatchObject({
      iiif: '',
      image: 'https://example.org/delivery?dps_func=stream&dps_pid=FL1',
      callNumber: 'State Library Victoria, MS 1',
    });
    expect(page(9, 'x').image).toBeUndefined();
  });
});

describe('the 1839 pilot pages', () => {
  const ann = JSON.parse(
    readFileSync(join(ROOT, 'data/journals/thomas-1839.json'), 'utf8'),
  ) as JournalAnnotations;
  const dir = join(ROOT, ann.dir);
  const parsed = readdirSync(dir)
    .filter((f) => /^page-\d+\.md$/.test(f))
    .sort()
    .map((f) => parsePage(readFileSync(join(dir, f), 'utf8')));
  const journal = assembleJournal(parsed, ann);

  it('load as eight entries', () => {
    expect(journal.entries.map((e) => e.date)).toEqual([
      '1839-01-04',
      '1839-01-13',
      '1839-01-14',
      '1839-01-15',
      '1839-01-17/1839-01-18',
      '1839-01-22',
      '1839-01-24',
      '1839-02-05',
    ]);
  });

  it('describe their journal for the shelf', () => {
    expect(journal.journal).toMatchObject({
      id: 'thomas-1839',
      writer: 'thomas',
      callNumber: 'MLMSS 214/vol. 1, Item 03',
      pageCount: 5,
      entryCount: 8,
      firstDate: '1839-01-04',
      lastDate: '1839-02-05',
    });
    expect(journal.entries.every((e) => e.journalId === 'thomas-1839')).toBe(true);
    expect(journal.pages.every((p) => p.journalId === 'thomas-1839')).toBe(true);
  });

  it('24 Jan has its margin note, footnote, both pages and the Yarra camp', () => {
    const e = journal.entries.find((x) => x.id === 'thomas-1839-01-24')!;
    expect(e.marginNotes).toEqual(['My first breakfast Party in Port Phillip was the Blacks']);
    expect(e.footnotes).toEqual(["Males & females have a hole perforated thro' their noses"]);
    expect(e.pageIds).toEqual(['thomas-v1-i03-p011', 'thomas-v1-i03-p012']);
    expect(e.placeIds[0]).toBe('yarra-camp-1839');
    expect(e.text).toContain('[pb: 12]');
    expect(e.status).toBe('draft');
  });

  it('matches the committed public/data/journals.json', () => {
    const built = JSON.parse(
      readFileSync(join(ROOT, 'public/data/journals.json'), 'utf8'),
    ) as JournalsFile;
    const mine = <T extends { journalId: string }>(xs: T[]) =>
      xs.filter((x) => x.journalId === journal.journal.id);
    expect(built.journals.find((j) => j.id === journal.journal.id)).toEqual(journal.journal);
    expect(mine(built.pages)).toEqual(journal.pages);
    const placeIds = new Set(journal.places.map((p) => p.id));
    expect(built.places.filter((p) => placeIds.has(p.id))).toEqual(journal.places);
    expect(mine(built.entries).map((e) => ({ ...e, image: undefined, audio: undefined }))).toEqual(
      journal.entries.map((e) => ({ ...e, image: undefined, audio: undefined })),
    );
  });

  it('refuses an entry that names an unknown place', () => {
    const bad = structuredClone(ann);
    bad.entries['thomas-1839-01-04'].placeIds = ['nowhere'];
    expect(() => assembleJournal(parsed, bad)).toThrow(/unknown place/);
  });
});
