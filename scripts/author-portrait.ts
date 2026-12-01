/**
 * Makes the pencil-sketch portrait of a journal's author used on the map pins and the author
 * filter (public/images/authors/<writer>.webp). An image-editing model redraws a public-domain
 * portrait as a pencil sketch; it is given the picture and told to keep the sitter as they are.
 * Check the result against the source, and record the source and its licence in
 * data/author-portraits.json.
 *
 *   node --env-file-if-exists=.env.local scripts/author-portrait.ts <writer> <source image> \
 *       <left> <top> <size> [--model bfl/flux-kontext-pro]
 *
 * left/top/size crop a square around the head and shoulders, in the source's pixels.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { ROOT } from './lib/paths.ts';

export const PORTRAIT_PROMPT =
  'Redraw this photograph as a graphite pencil portrait sketch on cream paper: loose hand-drawn ' +
  'lines and soft hatched shading, in the manner of an 1830s sketchbook. Keep the same person, ' +
  'with the same face, age, expression, hair, pose and clothing as in the photograph. Head and ' +
  'shoulders, plain empty cream background, no text.';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    model: { type: 'string', default: 'bfl/flux-kontext-pro' },
    // What must be kept, in words, for portraits the model otherwise redraws as someone else.
    keep: { type: 'string' },
    // Lighten a dark painting first so the face is clear to the model.
    lighten: { type: 'boolean', default: false },
    out: { type: 'string' },
  },
});
const [writer, source, left, top, size] = positionals;
if (!writer || !source || !size) {
  throw new Error('usage: author-portrait.ts <writer> <source image> <left> <top> <size>');
}
const crop = await sharp(source)
  .extract({ left: Number(left), top: Number(top), width: Number(size), height: Number(size) })
  .resize(768, 768, { kernel: 'lanczos3' })
  .normalise(values.lighten ? { lower: 2, upper: 92 } : { lower: 1, upper: 99 })
  .gamma(values.lighten ? 1.6 : 1)
  .png()
  .toBuffer();
const { generateImage } = await import('ai');
const { image } = await generateImage({
  model: values.model,
  prompt: {
    images: [crop],
    text: values.keep ? `${PORTRAIT_PROMPT} ${values.keep}` : PORTRAIT_PROMPT,
  },
  size: '1024x1024',
  seed: 1839,
  abortSignal: AbortSignal.timeout(180_000),
});
const dir = join(ROOT, 'public', 'images', 'authors');
mkdirSync(dir, { recursive: true });
const out = values.out ?? join(dir, `${writer}.webp`);
writeFileSync(
  out,
  await sharp(image.uint8Array).resize(320, 320, { fit: 'cover' }).webp({ quality: 80 }).toBuffer(),
);
console.log(`[author-portrait] wrote ${out} with ${values.model}`);
