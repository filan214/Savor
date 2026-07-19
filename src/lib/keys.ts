import * as SecureStore from 'expo-secure-store';

/**
 * API keys live on-device only (expo-secure-store), never in the bundle.
 * v1 tradeoff documented in IMPLEMENTATION_GUIDE §0; a published app would
 * proxy these calls through a backend.
 */

export const API_KEY_IDS = ['openrouter', 'gemini', 'usda'] as const;
export type ApiKeyId = (typeof API_KEY_IDS)[number];

const STORE_PREFIX = 'savor.apikey.';

export const API_KEY_META: Record<
  ApiKeyId,
  { label: string; hint: string; url: string }
> = {
  openrouter: {
    label: 'OpenRouter',
    hint: 'Powers the food-logging agent (model routing + fallback).',
    url: 'https://openrouter.ai/keys',
  },
  gemini: {
    label: 'Google Gemini',
    hint: 'Generates the studio-style food images.',
    url: 'https://aistudio.google.com/apikey',
  },
  usda: {
    label: 'USDA FoodData Central',
    hint: 'Real nutrition data lookups. Free.',
    url: 'https://fdc.nal.usda.gov/api-key-signup.html',
  },
};

export async function getKey(id: ApiKeyId): Promise<string | null> {
  return SecureStore.getItemAsync(STORE_PREFIX + id);
}

export async function setKey(id: ApiKeyId, value: string): Promise<void> {
  const trimmed = value.trim();
  if (!trimmed) {
    await SecureStore.deleteItemAsync(STORE_PREFIX + id);
    return;
  }
  await SecureStore.setItemAsync(STORE_PREFIX + id, trimmed);
}

export async function deleteKey(id: ApiKeyId): Promise<void> {
  await SecureStore.deleteItemAsync(STORE_PREFIX + id);
}

/** All keys currently stored, as a lookup for prefilling the settings form. */
export async function getAllKeys(): Promise<Record<ApiKeyId, string>> {
  const entries = await Promise.all(
    API_KEY_IDS.map(async (id) => [id, (await getKey(id)) ?? ''] as const),
  );
  return Object.fromEntries(entries) as Record<ApiKeyId, string>;
}

/**
 * Onboarding completion signal. The agent needs OpenRouter to function, so we
 * treat that key as the gate; USDA/Gemini can be added later without blocking.
 */
export async function hasCompletedOnboarding(): Promise<boolean> {
  const openrouter = await getKey('openrouter');
  return !!openrouter;
}
