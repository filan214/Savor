import { Directory, File, Paths } from 'expo-file-system';

import { cacheImage, getCachedImage, setEntryImage } from '@/db/queries';
import { buildFoodImagePrompt } from '@/services/agent/prompts';

/**
 * Food image pipeline (IMPLEMENTATION_GUIDE §4.2).
 *
 * getOrCreateImage: cache hit by normalizedKey → return local uri; on miss,
 * generate with Pollinations (free, keyless text-to-image) using the SHARED
 * style anchor, download the bytes into the document directory, record the
 * cache row, and return the uri.
 *
 * A per-food deterministic seed keeps the same food visually stable across
 * regenerations and matches the cache key. Failure (offline, API error)
 * resolves to null — the card keeps its placeholder and logging is never
 * blocked.
 */

const IMAGES_DIR = 'food-images';
const IMAGE_SIZE = 768;
const POLLINATIONS_MODEL = 'flux';

// De-dupe concurrent generations for the same key (e.g. same food twice in one meal).
const inFlight = new Map<string, Promise<string | null>>();

export async function getOrCreateImage(
  normalizedKey: string,
  foodName: string,
): Promise<string | null> {
  if (!normalizedKey) return null;

  const cached = await getCachedImage(normalizedKey);
  if (cached) {
    if (__DEV__) console.log(`[Savor] image cache HIT for "${normalizedKey}" (no API call)`);
    return cached;
  }

  const pending = inFlight.get(normalizedKey);
  if (pending) return pending;

  const task = generateAndCache(normalizedKey, foodName).finally(() =>
    inFlight.delete(normalizedKey),
  );
  inFlight.set(normalizedKey, task);
  return task;
}

/** App-layer side effect: generate an image for a new entry and attach it when ready. */
export async function enqueueEntryImage(
  entryId: number,
  normalizedKey: string,
  foodName: string,
): Promise<void> {
  const uri = await getOrCreateImage(normalizedKey, foodName);
  if (uri) await setEntryImage(entryId, uri);
}

async function generateAndCache(
  normalizedKey: string,
  foodName: string,
): Promise<string | null> {
  try {
    const prompt = buildFoodImagePrompt(foodName);
    const url = buildPollinationsUrl(prompt, seedFrom(normalizedKey));

    const dir = new Directory(Paths.document, IMAGES_DIR);
    dir.create({ intermediates: true, idempotent: true });

    const target = new File(dir, `${safeFileName(normalizedKey)}.jpg`);
    if (target.exists) target.delete(); // downloadFileAsync writes a fresh file

    const file = await File.downloadFileAsync(url, target);

    await cacheImage(normalizedKey, file.uri, prompt);
    if (__DEV__) console.log(`[Savor] image cached for "${normalizedKey}"`);
    return file.uri;
  } catch (err) {
    if (__DEV__) console.log('[Savor] image gen error:', err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Pollinations text-to-image URL. Keyless GET that returns the image bytes
 * directly. `nologo` drops the watermark; the deterministic `seed` pins the
 * look for a given food so re-logging (before it lands in the cache) is stable.
 */
function buildPollinationsUrl(prompt: string, seed: number): string {
  const path = encodeURIComponent(prompt);
  return (
    `https://image.pollinations.ai/prompt/${path}` +
    `?width=${IMAGE_SIZE}&height=${IMAGE_SIZE}&model=${POLLINATIONS_MODEL}&seed=${seed}&nologo=true`
  );
}

/** Stable non-negative FNV-1a hash → a repeatable seed for a normalized food key. */
function seedFrom(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1_000_000;
}

function safeFileName(key: string): string {
  return key.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'food';
}
