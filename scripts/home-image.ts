/**
 * The home page illustration (public/images/home/palimpsest.webp), generated through Vercel AI
 * Gateway. Same rules as docs/images.md: land and paper only, no people, no cultural objects.
 *
 *   node --env-file-if-exists=.env.local scripts/home-image.ts --model <provider/model> [--yes]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT } from './lib/paths.ts';

export const HOME_IMAGE_PROMPT =
  'A palimpsest. An aged cream manuscript page covered in rows of faded brown iron-gall ink handwriting, ' +
  'the ink worn thin so that an older graphite pencil drawing shows through underneath it: a wide river ' +
  'winding across open plains between river red gums, with low wooded ranges on the horizon. The lines of ' +
  'handwriting bend to follow the river and the contours of the land. Sepia ink and soft graphite on ' +
  'foxed paper, seen flat from above, wide landscape format. An empty landscape with no people or animals.';

const { values } = parseArgs({
  options: {
    model: { type: 'string', default: process.env.AI_GATEWAY_MODEL },
    yes: { type: 'boolean', default: false },
  },
});
if (!values.model) throw new Error('--model <provider/model> is required');
console.log(`[home-image] 1 picture with ${values.model}`);
if (values.yes) {
  const { generateImage } = await import('ai');
  const { default: sharp } = await import('sharp');
  const { image } = await generateImage({
    model: values.model,
    prompt: HOME_IMAGE_PROMPT,
    size: '1536x1024',
    seed: 1839,
    abortSignal: AbortSignal.timeout(180_000),
  });
  const webp = await sharp(image.uint8Array)
    .resize(1600, 1066, { fit: 'cover' })
    .webp({ quality: 70 })
    .toBuffer();
  const dir = join(ROOT, 'public', 'images', 'home');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'palimpsest.webp'), webp);
  console.log(`  ✓ public/images/home/palimpsest.webp (${Math.round(webp.length / 1024)} KB)`);
} else {
  console.log('  Dry run. Add --yes to generate.');
}
