/**
 * WS10: pictures for journal entries, generated through Vercel AI Gateway from the prompts in
 * data/journals/<journal>.json (`entries.<id>.image`). Same rules as docs/images.md: the scene only
 * (camp, river, huts), no people and no cultural objects.
 *
 *   node scripts/journal-images.ts --model <provider/model> [--ids thomas-1839-01-24] [--redo] [--yes]
 *
 * Without --yes it only lists what it would make. Needs AI_GATEWAY_API_KEY (or VERCEL_OIDC_TOKEN).
 * Saves public/images/journal/<entry id>.webp and records alt text and credit in
 * data/journal-images.json. Afterwards run `node scripts/build-journals.ts`.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { readJson, writeJsonFormatted } from './lib/io.ts';
import type { JournalAnnotations, JournalImageManifest } from './lib/journals.ts';
import { seedFor } from './lib/nation-images.ts';
import {
  JOURNAL_IMAGES_DIR,
  JOURNAL_IMAGES_FILE,
  JOURNALS_DATA_DIR,
  todayAu,
} from './lib/paths.ts';

const OUT_PX = 960;
const WEBP_QUALITY = 72;
const LEAD =
  'Graphite pencil sketch on cream paper, soft shading, loose hand-drawn lines, in the manner of an 1830s field sketchbook.';
const CLOSING = 'A quiet, empty scene with no people, animals or writing.';

async function main() {
  const { values } = parseArgs({
    options: {
      model: { type: 'string', default: process.env.AI_GATEWAY_MODEL },
      ids: { type: 'string' },
      redo: { type: 'boolean', default: false },
      yes: { type: 'boolean', default: false },
    },
  });
  if (!values.model) throw new Error('--model <provider/model> (or AI_GATEWAY_MODEL) is required');
  const model = values.model;

  const prompts = new Map<string, { prompt: string; alt: string }>();
  for (const file of readdirSync(JOURNALS_DATA_DIR).filter((f) => f.endsWith('.json'))) {
    const ann = readJson<JournalAnnotations>(join(JOURNALS_DATA_DIR, file));
    for (const [id, a] of Object.entries(ann.entries)) if (a.image) prompts.set(id, a.image);
  }
  const only = values.ids?.split(',').map((s) => s.trim());
  for (const id of only ?? []) if (!prompts.has(id)) throw new Error(`${id} has no image prompt`);
  const todo = (only ?? [...prompts.keys()]).filter(
    (id) => values.redo || !existsSync(join(JOURNAL_IMAGES_DIR, `${id}.webp`)),
  );
  console.log(`[journal-images] ${todo.length} picture(s) with ${model}: ${todo.join(', ')}`);
  if (todo.length === 0) return;
  if (!values.yes) return console.log('  Dry run. Add --yes to generate.');
  if (!process.env.AI_GATEWAY_API_KEY && !process.env.VERCEL_OIDC_TOKEN) {
    throw new Error('set AI_GATEWAY_API_KEY (or VERCEL_OIDC_TOKEN) in the environment first');
  }

  const { generateImage } = await import('ai');
  const { default: sharp } = await import('sharp');
  mkdirSync(JOURNAL_IMAGES_DIR, { recursive: true });
  const manifest: JournalImageManifest = existsSync(JOURNAL_IMAGES_FILE)
    ? readJson<JournalImageManifest>(JOURNAL_IMAGES_FILE)
    : {};
  const failed: string[] = [];
  for (const id of todo) {
    const p = prompts.get(id)!;
    try {
      const { image } = await generateImage({
        model,
        prompt: `${LEAD} ${p.prompt} ${CLOSING}`,
        size: '1024x1024',
        seed: seedFor(id),
        abortSignal: AbortSignal.timeout(180_000),
      });
      const webp = await sharp(image.uint8Array)
        .resize(OUT_PX, OUT_PX, { fit: 'cover' })
        .webp({ quality: WEBP_QUALITY })
        .toBuffer();
      writeFileSync(join(JOURNAL_IMAGES_DIR, `${id}.webp`), webp);
      manifest[id] = {
        alt: p.alt,
        credit: `Pencil illustration, AI-generated with ${model}, ${todayAu()}. An imagined scene, not a record.`,
      };
      const sorted = Object.fromEntries(
        Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b, 'en')),
      );
      await writeJsonFormatted(JOURNAL_IMAGES_FILE, sorted);
      console.log(`  ✓ ${id} (${Math.round(webp.length / 1024)} KB)`);
    } catch (err) {
      failed.push(id);
      console.error(`  ✗ ${id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (failed.length) process.exitCode = 1;
  else console.log('  Next: node scripts/build-journals.ts');
}

try {
  await main();
} catch (err) {
  console.error(`[journal-images] ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
