import type { JournalsFile } from '../types/journal';

export const JOURNALS_URL = `${import.meta.env.BASE_URL}data/journals.json`;

/** Light structural check; scripts/build-journals.ts does the real validation. */
export function parseJournalsFile(data: unknown): JournalsFile {
  const f = data as Partial<JournalsFile> | null;
  if (
    typeof f !== 'object' ||
    f === null ||
    !Array.isArray(f.journals) ||
    !Array.isArray(f.pages) ||
    !Array.isArray(f.entries) ||
    !Array.isArray(f.places)
  ) {
    throw new Error('journals file is malformed');
  }
  for (const e of f.entries) {
    if (typeof e?.id !== 'string' || typeof e.text !== 'string' || !Array.isArray(e.placeIds)) {
      throw new Error('journals file has a malformed entry');
    }
  }
  return f as JournalsFile;
}

export async function loadJournals(fetchImpl: typeof fetch = fetch): Promise<JournalsFile> {
  const res = await fetchImpl(JOURNALS_URL);
  // Vite's dev server answers unknown paths with index.html, so check the type too.
  if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) {
    throw new Error(`failed to load ${JOURNALS_URL} (HTTP ${res.status})`);
  }
  return parseJournalsFile(await res.json());
}
