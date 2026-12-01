/**
 * WS10: a voiceover for each journal entry, generated through Vercel AI Gateway. The voice reads the
 * transcription as written (see `speechText` in src/journal/tokens.ts).
 *
 *   node scripts/journal-audio.ts [--model elevenlabs/eleven-multilingual-v2] [--voice <voice id>]
 *       [--ids thomas-1839-01-24] [--redo] [--yes]
 *
 * Without --yes it only lists what it would make and the cost. Needs AI_GATEWAY_API_KEY (or
 * VERCEL_OIDC_TOKEN). Saves public/audio/journal/<entry id>.mp3 and records the credit in
 * data/journal-audio.json. Afterwards run `node scripts/build-journals.ts`.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import type { JournalsFile } from '../src/types/journal.ts';
import { speechText } from '../src/journal/tokens.ts';
import { readJson, writeJsonFormatted } from './lib/io.ts';
import type { JournalAnnotations, JournalAudioManifest } from './lib/journals.ts';
import {
  JOURNAL_AUDIO_DIR,
  JOURNAL_AUDIO_FILE,
  JOURNALS_DATA_DIR,
  JOURNALS_FILE,
  todayAu,
} from './lib/paths.ts';

/** ElevenLabs "Daniel": a deep, measured British male voice. */
const DEFAULT_VOICE = 'onwK4e9ZLuTAKqWW03F9';
const DEFAULT_MODEL = 'elevenlabs/eleven-multilingual-v2';

async function main() {
  const { values } = parseArgs({
    options: {
      model: { type: 'string', default: DEFAULT_MODEL },
      voice: { type: 'string', default: DEFAULT_VOICE },
      'voice-name': { type: 'string', default: 'Daniel' },
      ids: { type: 'string' },
      redo: { type: 'boolean', default: false },
      yes: { type: 'boolean', default: false },
    },
  });
  const entries = readJson<JournalsFile>(JOURNALS_FILE).entries;
  // A journal can name its own voice (data/journals/<journal>.json, `voice`).
  const voices = new Map<string, { id: string; name: string }>();
  for (const file of readdirSync(JOURNALS_DATA_DIR).filter((f) => f.endsWith('.json'))) {
    const ann = readJson<JournalAnnotations>(join(JOURNALS_DATA_DIR, file));
    if (ann.voice) voices.set(ann.id, ann.voice);
  }
  const only = values.ids?.split(',').map((s) => s.trim());
  for (const id of only ?? []) {
    if (!entries.some((e) => e.id === id)) throw new Error(`unknown entry ${id}`);
  }
  const todo = entries
    .filter((e) => !only || only.includes(e.id))
    .filter((e) => values.redo || !existsSync(join(JOURNAL_AUDIO_DIR, `${e.id}.mp3`)));
  const chars = todo.reduce((n, e) => n + speechText(e.text).length, 0);
  console.log(
    `[journal-audio] ${todo.length} recording(s), ${chars} characters, with ${values.model}`,
  );
  if (todo.length === 0) return;
  if (!values.yes) return console.log('  Dry run. Add --yes to generate.');
  if (!process.env.AI_GATEWAY_API_KEY && !process.env.VERCEL_OIDC_TOKEN) {
    throw new Error('set AI_GATEWAY_API_KEY (or VERCEL_OIDC_TOKEN) in the environment first');
  }

  const { generateSpeech } = await import('ai');
  mkdirSync(JOURNAL_AUDIO_DIR, { recursive: true });
  const manifest: JournalAudioManifest = existsSync(JOURNAL_AUDIO_FILE)
    ? readJson<JournalAudioManifest>(JOURNAL_AUDIO_FILE)
    : {};
  const failed: string[] = [];
  for (const e of todo) {
    const voice = voices.get(e.journalId) ?? { id: values.voice, name: values['voice-name'] };
    try {
      const { audio } = await generateSpeech({
        model: values.model,
        text: speechText(e.text),
        voice: voice.id,
        outputFormat: 'mp3',
        language: 'en',
        abortSignal: AbortSignal.timeout(240_000),
      });
      writeFileSync(join(JOURNAL_AUDIO_DIR, `${e.id}.mp3`), audio.uint8Array);
      manifest[e.id] = {
        credit: `Read by an AI-generated voice (${values.model}, “${voice.name}”), ${todayAu()}`,
      };
      const sorted = Object.fromEntries(
        Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b, 'en')),
      );
      await writeJsonFormatted(JOURNAL_AUDIO_FILE, sorted);
      console.log(`  ✓ ${e.id} (${Math.round(audio.uint8Array.length / 1024)} KB)`);
    } catch (err) {
      failed.push(e.id);
      console.error(`  ✗ ${e.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (failed.length) process.exitCode = 1;
  else console.log('  Next: node scripts/build-journals.ts');
}

try {
  await main();
} catch (err) {
  console.error(`[journal-audio] ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
