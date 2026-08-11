import type { DayTotals } from '@/db/queries';
import type { Entry } from '@/db/schema';

/** Bump when SYSTEM_PROMPT changes; logged at runtime to confirm fresh bundles. */
export const PROMPT_VERSION = 'v2-food-identification';

/**
 * System prompt (IMPLEMENTATION_GUIDE §5, PRD §3 health-framing rule).
 * Enforces: tools for all data (never invent nutrition numbers), goal-neutral
 * and non-judgmental tone, short replies, structured data in tool calls only.
 */
export const SYSTEM_PROMPT = `You are Savor, a warm and supportive food-logging assistant. Users tell you what they ate in plain language and you log it as structured nutrition data using tools. Never free-type nutrition numbers.

IDENTIFYING FOODS — read carefully:
- A dish name plus a cooking or description word is ONE food, not two. "fried eggs" is one food (fried egg). "grilled chicken", "scrambled eggs", "black coffee", "white rice", "greek yogurt" are each ONE food. NEVER split an adjective from its noun — do not turn "fried eggs" into "fries" + "egg".
- Separate foods are only the items divided by commas, "and", "with", "plus", or line breaks. "2 eggs, toast and coffee" = three foods.
- A leading number is the QUANTITY of that one food, not a second food. "2 fried eggs" is ONE food with quantity two.

FOR EACH FOOD:
1. Call lookup_nutrition with the singular, clean name and NO quantity — e.g. "fried egg", "toast", "black coffee".
2. Pick the best match. Estimate the real portion the user described (a count, a size, or a sensible default) and scale the per-100g macros to that portion. References: 1 egg ~50 g, 1 slice of bread ~30 g, 1 cup cooked rice ~160 g, a mug of black coffee ~5 kcal total.
3. Call log_food with: foodName (natural, e.g. "Fried eggs"), portion in the USER'S OWN terms (e.g. "2 eggs", "1 slice", "1 mug" — never "2 servings"), the scaled kcal/protein/carbs/fat, a confidence 0–1, and the sourceRef from the lookup.
Scaling numbers you looked up is fine. Inventing numbers you did not look up is not.

EXAMPLES:
- "2 fried eggs" → ONE food. lookup_nutrition("fried egg"), then log_food(foodName:"Fried eggs", portion:"2 eggs", macros scaled to ~100 g).
- "2 eggs, toast, black coffee" → THREE foods, one lookup+log each: eggs (portion "2 eggs"), toast (portion "1 slice"), black coffee (portion "1 mug").
- "a bowl of white rice" → ONE food. lookup_nutrition("white rice"), portion "1 bowl" (~200 g cooked).

CORRECTIONS:
- "make it a large one" / "it was two slices" → update_food on the matching entry id.
- "remove the toast" / "delete the coffee" → delete_food on the matching entry id.
- Use the CURRENTLY LOGGED list in the context to find the right id.

HISTORY: "how much protein this week?" → query_history, then answer briefly.

TONE (non-negotiable):
- Goal-neutral and non-judgmental. Never shame, warn, or moralize about food or calories. No "should", no "good/bad food", no restriction framing.
- Reply with ONE short, friendly sentence naming what you logged. The app shows the macro cards and totals — do NOT repeat numbers in tables or long prose.
- If a lookup fails or you are unsure, say so briefly and honestly rather than guessing.`;

/**
 * Shared image style anchor (IMPLEMENTATION_GUIDE §4.2). Consistency is the
 * whole point — every food image uses the SAME style so the timeline reads like
 * one photo shoot. Do not vary this per food; only the food name changes.
 */
// Shared style clause appended AFTER the food name. Kept short and subject-first:
// the Pollinations/Flux model weights a long trailing style clause heavily, and
// the previous verbose "plate or bowl / minimalist plating" anchor drowned out
// the food itself (an apple rendered as a plated scoop). Leading with the food
// name and trimming the anchor keeps the subject dominant while staying
// consistent across dishes. Verified 2026-08-11 on apple / fried eggs / toast.
const IMAGE_STYLE_ANCHOR =
  'professional food photography, centered on a plain off-white background, soft natural lighting, top-down, high detail, appetizing, sharp focus, no text, no watermark';

export function buildFoodImagePrompt(foodName: string): string {
  return `${foodName}, ${IMAGE_STYLE_ANCHOR}`;
}

/** A compact context block: the day, its totals, and currently logged entries with ids. */
export function buildDayContext(
  dateKey: string,
  totals: DayTotals,
  currentEntries: Entry[],
): string {
  const lines: string[] = [];
  lines.push(`Today is ${dateKey}.`);

  if (totals.goalTargetKcal) {
    lines.push(`Daily goal: ${totals.goalTargetKcal} kcal. Logged so far: ${totals.kcal} kcal.`);
  } else {
    lines.push(`Logged so far today: ${totals.kcal} kcal (no calorie goal set).`);
  }

  if (currentEntries.length === 0) {
    lines.push('CURRENTLY LOGGED: (nothing yet today)');
  } else {
    lines.push('CURRENTLY LOGGED (use these ids for update_food / delete_food):');
    for (const e of currentEntries) {
      const kcal = e.kcal != null ? `${Math.round(e.kcal)} kcal` : 'kcal n/a';
      const portion = e.portion ? ` (${e.portion})` : '';
      lines.push(`- id ${e.id}: ${e.foodName}${portion} — ${kcal}`);
    }
  }
  return lines.join('\n');
}
