// Marker tokens of a diplomatic transcription. No imports, so the Node scripts can use it too.

export type Token =
  | { type: 'text'; text: string }
  | { type: 'del'; text: string } // [del: …] struck through by the writer
  | { type: 'uncertain'; text: string } // word [?]
  | { type: 'illegible' } // […]
  | { type: 'mark' } // ✓, the writer's footnote tick
  | { type: 'pageBreak'; page: number } // [pb: N]
  | { type: 'continues'; page: number }; // [cont: N], runs on to a page not transcribed yet

const MARKER = /\[del: ([^\]]*)\]|(\S+) \[\?\]|\[pb: (\d+)\]|\[cont: (\d+)\]|(\[…\])|(✓)/g;

/** Splits transcription text at its markers (see the transcription README for the conventions). */
export function tokenise(text: string): Token[] {
  const out: Token[] = [];
  let last = 0;
  for (const m of text.matchAll(MARKER)) {
    if (m.index > last) out.push({ type: 'text', text: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ type: 'del', text: m[1] });
    else if (m[2] !== undefined) out.push({ type: 'uncertain', text: m[2] });
    else if (m[3] !== undefined) out.push({ type: 'pageBreak', page: Number(m[3]) });
    else if (m[4] !== undefined) out.push({ type: 'continues', page: Number(m[4]) });
    else if (m[5] !== undefined) out.push({ type: 'illegible' });
    else out.push({ type: 'mark' });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ type: 'text', text: text.slice(last) });
  return out;
}

/** The words only: markers dropped, line-end hyphenation left as written. */
export function plainText(text: string): string {
  return tokenise(text)
    .map((t) => (t.type === 'text' || t.type === 'uncertain' ? t.text : ' '))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The transcription keeps the manuscript's line breaks; for reading, each paragraph runs on. Lines
 * are joined with a space, a word broken at a line end ("vi-" / "sit") is closed up, and a blank
 * line still starts a new paragraph. An indented line (verse) keeps its own line.
 */
export function reflow(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((para) => {
      let out = '';
      for (const raw of para.split('\n')) {
        const line = raw.trim();
        if (!line) continue;
        if (!out) out = line;
        else if (/^\s{2,}/.test(raw)) out += `\n${raw.trimEnd()}`;
        else if (/[A-Za-z]-$/.test(out) && /^[a-z]/.test(line)) out = out.slice(0, -1) + line;
        else out += ` ${line}`;
      }
      return out;
    })
    .filter(Boolean)
    .join('\n\n');
}

/** Abbreviations Thomas uses, spelled out so a voice can read them. */
const SPOKEN: [RegExp, string][] = [
  [/&c\b\.?/g, 'et cetera'],
  [/&/g, 'and'],
  [/\byrs\b/g, 'years'],
  [/\bRect\b/gi, 'receipt'],
  [/\brecd\b/g, 'received'],
  [/\bSeptr\b/g, 'September'],
  [/\bAugt\b/g, 'August'],
  [/\bwth\b/g, 'with'],
  [/\bBks\b/g, 'books'],
  [/\bAborigl\b/g, 'Aboriginal'],
  [/\bindependt\b/g, 'independent'],
  [/\bInst\b/g, 'instant'],
  [/\bNo (?=\d)/g, 'Number '],
  [/\bEsqr\b/g, 'Esquire'],
  [/\bRt Hon\b/g, 'Right Honourable'],
  [/\bMorng\b/g, 'morning'],
  [/\beven'g/g, 'evening'],
  [/\blb\b/g, 'pound'],
  [/\bCaptn\b/g, 'Captain'],
  [/\bRichd\b/g, 'Richard'],
  [/\b(?:Wm|Willm)\b/g, 'William'],
  [/\bNth\b/g, 'North'],
  [/\b([A-Z])—/g, '$1'],
];

/**
 * The entry as a voice should read it: what the writer left standing (struck words and note marks
 * dropped), words broken at a line end rejoined, abbreviations spelled out. Wording is unchanged.
 */
export function speechText(text: string): string {
  const BREAK = '\uE000';
  let out = '';
  for (const t of tokenise(text)) {
    if (t.type === 'text' || t.type === 'uncertain') out += t.text;
    else out += t.type === 'pageBreak' ? BREAK : ' ';
  }
  out = out
    // A catchword at the foot of a page ("su-") is repeated in full on the next ("Superintendent").
    .replace(/(\w+)-\s*\uE000\s*(\w+)/g, (_m, a: string, b: string) =>
      b.toLowerCase().startsWith(a.toLowerCase()) ? b : a + b,
    )
    .replaceAll(BREAK, ' ')
    .replace(/(\w)-\n\s*(\w)/g, '$1$2');
  for (const [from, to] of SPOKEN) out = out.replace(from, to);
  return out
    .replace(/\s*—\s*/g, ', ')
    .replace(/,(\s*,)+/g, ',')
    .replace(/\s+/g, ' ')
    .replace(/^[,\s]+|[-,\s]+$/g, '')
    .trim();
}
