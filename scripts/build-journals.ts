/**
 * WS10: transcriptions/<journal>/page-NN.md + data/journals/<journal>.json (+ data/journal-images.json)
 * → public/data/journals.json.
 *
 *   node scripts/build-journals.ts
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { JournalsFile } from '../src/types/journal.ts';
import { readJson, writeJsonFormatted } from './lib/io.ts';
import type {
  JournalAnnotations,
  JournalAudioManifest,
  JournalImageManifest,
} from './lib/journals.ts';
import { assembleJournal, parsePage } from './lib/journals.ts';
import {
  JOURNAL_AUDIO_DIR,
  JOURNAL_AUDIO_FILE,
  JOURNAL_IMAGES_DIR,
  JOURNAL_IMAGES_FILE,
  JOURNALS_DATA_DIR,
  JOURNALS_FILE,
  ROOT,
  todayAu,
} from './lib/paths.ts';

async function main() {
  const images: JournalImageManifest = existsSync(JOURNAL_IMAGES_FILE)
    ? readJson<JournalImageManifest>(JOURNAL_IMAGES_FILE)
    : {};
  for (const id of Object.keys(images)) {
    if (!existsSync(join(JOURNAL_IMAGES_DIR, `${id}.webp`))) {
      throw new Error(`data/journal-images.json lists ${id} but its picture is missing`);
    }
  }

  const audio: JournalAudioManifest = existsSync(JOURNAL_AUDIO_FILE)
    ? readJson<JournalAudioManifest>(JOURNAL_AUDIO_FILE)
    : {};
  for (const id of Object.keys(audio)) {
    if (!existsSync(join(JOURNAL_AUDIO_DIR, `${id}.mp3`))) {
      throw new Error(`data/journal-audio.json lists ${id} but its recording is missing`);
    }
  }

  const out: JournalsFile = {
    generatedAt: todayAu(),
    journals: [],
    pages: [],
    entries: [],
    places: [],
  };
  const claimed = new Set<string>();
  for (const file of readdirSync(JOURNALS_DATA_DIR).filter((f) => f.endsWith('.json'))) {
    const ann = readJson<JournalAnnotations>(join(JOURNALS_DATA_DIR, file));
    const dir = join(ROOT, ann.dir);
    const parsed = readdirSync(dir)
      .filter((f) => /^page-\d+\.md$/.test(f))
      .sort()
      .map((f) => {
        try {
          return parsePage(readFileSync(join(dir, f), 'utf8'));
        } catch (err) {
          throw new Error(`${ann.dir}/${f}: ${err instanceof Error ? err.message : String(err)}`, {
            cause: err,
          });
        }
      });
    const mine: JournalImageManifest = {};
    for (const [id, v] of Object.entries(images)) {
      if (id in ann.entries) {
        mine[id] = v;
        claimed.add(id);
      }
    }
    const voices = Object.fromEntries(Object.entries(audio).filter(([id]) => id in ann.entries));
    const j = assembleJournal(parsed, ann, mine, voices);
    if (out.journals.some((q) => q.id === j.journal.id)) {
      throw new Error(`journal id ${j.journal.id} is used twice`);
    }
    out.journals.push(j.journal);
    out.pages.push(...j.pages);
    out.entries.push(...j.entries);
    for (const p of j.places) {
      if (out.places.some((q) => q.id === p.id)) throw new Error(`place id ${p.id} is used twice`);
      out.places.push(p);
    }
    console.log(
      `[journals] ${file}: ${j.pages.length} pages, ${j.entries.length} entries, ${j.places.length} places`,
    );
  }
  for (const id of Object.keys(images)) {
    if (!claimed.has(id)) throw new Error(`data/journal-images.json: no entry with id ${id}`);
  }
  out.journals.sort((a, b) => a.firstDate.localeCompare(b.firstDate));
  out.entries.sort((a, b) => a.date.localeCompare(b.date));
  await writeJsonFormatted(JOURNALS_FILE, out);
  console.log(`[journals] wrote public/data/journals.json (${out.entries.length} entries)`);
}

try {
  await main();
} catch (err) {
  console.error(`[build-journals] ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
