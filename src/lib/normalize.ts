/**
 * Normalized food key (IMPLEMENTATION_GUIDE §3).
 *
 * Contract: deterministic. This key drives BOTH image reuse and entry
 * de-duplication, so its output must be stable across releases. Changing the
 * rules invalidates the image cache.
 *
 * Rules: lowercase, trim, strip leading quantities/units, collapse whitespace,
 * drop trailing punctuation, singularize obvious plurals.
 *   "2 Fried Eggs" -> "fried egg"
 *   "a bowl of white rice" -> "white rice"
 */

// Leading count/quantity words and numeric amounts, optionally followed by a unit.
const LEADING_QUANTITY_RE =
  /^(?:(?:\d+(?:[.,]\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|some|couple|few|half)\s+)+/;

// Measurement + container units to strip when they lead the phrase.
const UNIT_WORDS = new Set([
  'g', 'gram', 'grams', 'kg', 'oz', 'ounce', 'ounces', 'lb', 'lbs', 'pound', 'pounds',
  'ml', 'l', 'liter', 'liters', 'litre', 'litres',
  'cup', 'cups', 'tbsp', 'tablespoon', 'tablespoons', 'tsp', 'teaspoon', 'teaspoons',
  'slice', 'slices', 'piece', 'pieces', 'serving', 'servings',
  'bowl', 'bowls', 'plate', 'plates', 'glass', 'glasses', 'can', 'cans',
  'bottle', 'bottles', 'pack', 'packs', 'packet', 'packets', 'handful', 'handfuls',
  'scoop', 'scoops', 'stick', 'sticks', 'bar', 'bars',
]);

const STOP_WORDS = new Set(['of', 'the', 'a', 'an']);

function singularize(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('ies')) return word.slice(0, -3) + 'y'; // berries -> berry
  if (/(ches|shes|xes|ses|zes)$/.test(word)) return word.slice(0, -2); // dishes -> dish
  if (word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1); // eggs -> egg
  return word;
}

export function normalizeFoodKey(input: string): string {
  let s = (input ?? '').toLowerCase().trim();
  if (!s) return '';

  // Strip leading numeric/word quantities repeatedly (e.g. "2 large ...").
  s = s.replace(LEADING_QUANTITY_RE, '');

  // Remove surrounding punctuation, collapse whitespace.
  s = s.replace(/[^\p{L}\p{N}\s%-]/gu, ' ').replace(/\s+/g, ' ').trim();

  let tokens = s.split(' ').filter(Boolean);

  // Drop leading unit and stop words until we hit a real food token.
  while (tokens.length > 1 && (UNIT_WORDS.has(tokens[0]) || STOP_WORDS.has(tokens[0]))) {
    tokens = tokens.slice(1);
  }

  // Remove interior stop words like "of".
  tokens = tokens.filter((t) => !STOP_WORDS.has(t));

  // Singularize the final noun (keeps modifiers intact: "fried eggs" -> "fried egg").
  if (tokens.length > 0) {
    tokens[tokens.length - 1] = singularize(tokens[tokens.length - 1]);
  }

  return tokens.join(' ').trim();
}
