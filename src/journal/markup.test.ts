import { describe, expect, it } from 'vitest';
import built from '../../public/data/journals.json';
import type { JournalsFile } from '../types/journal';
import type { Nation } from '../types/nation';
import {
  formatEntryDate,
  formatShortDate,
  nearestNation,
  plainText,
  searchEntries,
  tokenise,
  reflow,
} from './markup';
import { pickVoice } from './sound';
import { speechText } from './tokens';

describe('markup', () => {
  it('tokenises deletions, uncertain readings, ticks and page breaks', () => {
    expect(tokenise('the [del: can] Gellies [?] ran ✓\n[pb: 10]\nend […]')).toEqual([
      { type: 'text', text: 'the ' },
      { type: 'del', text: 'can' },
      { type: 'text', text: ' ' },
      { type: 'uncertain', text: 'Gellies' },
      { type: 'text', text: ' ran ' },
      { type: 'mark' },
      { type: 'text', text: '\n' },
      { type: 'pageBreak', page: 10 },
      { type: 'text', text: '\nend ' },
      { type: 'illegible' },
    ]);
  });

  it('plainText keeps the words and drops the markers', () => {
    expect(plainText('Dr Gellies [?] their [del: old]\nsu- [cont: 14]')).toBe(
      'Dr Gellies their su-',
    );
  });

  it('nearestNation ignores far points and regional places', () => {
    const nation = (id: string, lng: number, lat: number) => ({ id, lng, lat }) as Nation;
    const nations = [nation('far', 143.7, -38.2), nation('near', 145.2, -37.9)];
    const camp = {
      lngLat: [144.97, -37.82] as [number, number],
      precision: 'approximate' as const,
    };
    expect(nearestNation(camp, nations)?.nation.id).toBe('near');
    expect(nearestNation(camp, nations.slice(0, 1))).toBeNull();
    expect(nearestNation({ ...camp, precision: 'regional' }, nations)).toBeNull();
  });
});

describe('the built journal', () => {
  const journal = built as JournalsFile;

  it('search for "Wonguim" finds the 14 Jan entry', () => {
    expect(searchEntries(journal.entries, 'wonguim').map((e) => e.id)).toEqual([
      'thomas-1839-01-14',
    ]);
    expect(searchEntries(journal.entries, '  ')).toHaveLength(journal.entries.length);
  });

  it('formats single days and ranges', () => {
    expect(formatEntryDate('1839-01-24')).toBe('Thursday 24 January 1839');
    expect(formatEntryDate('1839-01-17/1839-01-18')).toBe(
      'Thursday 17 January – Friday 18 January 1839',
    );
    expect(formatShortDate('1839-01-24')).toBe('24 Jan 1839');
    expect(formatShortDate('1839-01-17/1839-01-18')).toBe('17–18 Jan 1839');
  });
});

describe('journal pins', () => {
  it('zoomed out, keeps one pin per group of nearby places', async () => {
    const { farZoomPlaces } = await import('./JournalLayer');
    const journal = built as JournalsFile;
    // One pin for the Port Phillip region and one for Sydney; the caller puts the busiest first.
    expect([...farZoomPlaces(journal.places)]).toEqual(['point-grant-1836', 'sydney-cove-1791']);
    const camp = journal.places.find((p) => p.id === 'yarra-camp-1839')!;
    expect([...farZoomPlaces([camp, ...journal.places])]).toEqual([
      'yarra-camp-1839',
      'sydney-cove-1791',
    ]);
    // Only regions left (the letterbook's places): one of them still gets a pin.
    const regions = journal.places.filter((p) => p.precision === 'regional');
    expect(farZoomPlaces(regions).size).toBeGreaterThan(0);
  });

  it('the author filter decides which places get a pin', async () => {
    const { usedPlaces } = await import('./JournalLayer');
    const journal = built as JournalsFile;
    const ids = (f: Parameters<typeof usedPlaces>[1], open: string | null = null) =>
      usedPlaces(journal, f, open).map((u) => u.place.id);
    expect(ids({ author: 'all' })).toContain('yarra-camp-1839');
    expect(ids({ author: 'all' })).toContain('sydney-cove-1791');
    expect(ids({ author: 'mccrae' })).toContain('jolimont-1841');
    expect(ids({ author: 'mccrae' })).not.toContain('yarra-camp-1839');
    expect(ids({ author: 'thomas' })).not.toContain('sydney-cove-1791');
    expect(ids({ author: 'robinson' })).toEqual([]);
    // The journal lying open keeps its pins whatever the filter says.
    expect(ids({ author: 'robinson' }, 'thomas-letters-1839')).toEqual([
      'yarra-banks-1839',
      'arthurs-seat-1839',
    ]);
  });
});

describe('reading aloud', () => {
  it('speechText rejoins broken words, drops struck text and marks, and spells out abbreviations', () => {
    expect(
      speechText('paid us a vi-\nsit, the blacks\n[del: can] sent it ✓ & Captn Lonsdale &c'),
    ).toBe('paid us a visit, the blacks sent it and Captain Lonsdale et cetera');
    // The catchword at the foot of a page is not read twice; a split word is joined.
    expect(speechText('Dr Gellies [?] their\nsu-\n[pb: 10]\nSuperintendent')).toBe(
      'Dr Gellies their Superintendent',
    );
    expect(speechText('look formid-\n[pb: 13]\nable more so — plainly tell-\n[cont: 14]')).toBe(
      'look formidable more so, plainly tell',
    );
  });

  it('pickVoice prefers a known British male voice, then any en-GB voice', () => {
    const v = (name: string, lang: string) => ({ name, lang }) as SpeechSynthesisVoice;
    const voices = [v('Samantha', 'en-US'), v('Kate', 'en-GB'), v('Daniel', 'en_GB')];
    expect(pickVoice(voices)?.name).toBe('Daniel');
    expect(pickVoice(voices.slice(0, 2))?.name).toBe('Kate');
    expect(pickVoice(voices.slice(0, 1))).toBeNull();
  });
});

describe('reflow', () => {
  it('runs the lines of a paragraph on and closes up words broken at a line end', () => {
    expect(
      reflow('paid us a vi-\nsit, the 2 Boys threw the Boomer-\nring (here called Wonguim)'),
    ).toBe('paid us a visit, the 2 Boys threw the Boomerring (here called Wonguim)');
  });

  it('keeps paragraphs, indented verse lines and markers', () => {
    expect(
      reflow(
        'Sir\n\nI have the honor\nto acknowledge [del: the]\nyour letter\n\nUnless thou Lord\n    our Schemes are vain',
      ),
    ).toBe(
      'Sir\n\nI have the honor to acknowledge [del: the] your letter\n\nUnless thou Lord\n    our Schemes are vain',
    );
    // A page break in mid-word is left for the reader to see.
    expect(reflow('look formid-\n[pb: 13]\nable more so')).toBe(
      'look formid- [pb: 13] able more so',
    );
    // A capital after a hyphen is a new word, not a broken one.
    expect(reflow('the Sirius-\nShe was wrecked')).toBe('the Sirius- She was wrecked');
  });
});
