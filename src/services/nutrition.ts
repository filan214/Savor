import { getKey } from '@/lib/keys';
import { normalizeFoodKey } from '@/lib/normalize';

/**
 * Nutrition lookups against USDA FoodData Central (IMPLEMENTATION_GUIDE §4.1).
 * The agent calls this via the `lookup_nutrition` tool, then scales the chosen
 * match by the parsed portion when it calls `log_food`. All macro values here
 * are per 100 g unless a serving is present.
 */

export type Macros = { kcal: number; protein: number; carbs: number; fat: number };

export type NutritionMatch = {
  fdcId: number;
  description: string;
  dataType: string;
  brand?: string;
  /** Canonical per-100g macros. */
  per100g: Macros;
  /** Manufacturer/household serving when USDA provides one. */
  serving?: { size: number; unit: string; macros: Macros };
  /** 0–1 name-match heuristic, surfaced on the card so estimates stay honest. */
  confidence: number;
  sourceRef: string;
};

const SEARCH_URL = 'https://api.nal.usda.gov/fdc/v1/foods/search';

// USDA nutrient numbers (stable identifiers in the search payload).
const NUTRIENT = {
  energyKcal: '208',
  protein: '203',
  fat: '204',
  carbs: '205',
} as const;

type RawNutrient = {
  nutrientNumber?: string;
  unitName?: string;
  value?: number;
};

type RawFood = {
  fdcId: number;
  description: string;
  dataType?: string;
  brandOwner?: string;
  brandName?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  foodNutrients?: RawNutrient[];
};

/** Pull the four macros out of a USDA foodNutrients array (per 100 g). */
export function mapFoodNutrients(nutrients: RawNutrient[] = []): Macros {
  const pick = (num: string, unit?: string) => {
    const match = nutrients.find(
      (n) => n.nutrientNumber === num && (!unit || n.unitName?.toUpperCase() === unit),
    );
    return typeof match?.value === 'number' ? match.value : 0;
  };
  return {
    kcal: pick(NUTRIENT.energyKcal, 'KCAL'),
    protein: pick(NUTRIENT.protein),
    carbs: pick(NUTRIENT.carbs),
    fat: pick(NUTRIENT.fat),
  };
}

/**
 * Name-match confidence. Exact/prefix matches on a generic (Foundation / SR
 * Legacy) entry score highest; loose token overlap and branded rows score lower.
 */
export function scoreMatch(query: string, description: string, dataType?: string): number {
  const q = normalizeFoodKey(query);
  const d = normalizeFoodKey(description);
  if (!q || !d) return 0.4;

  let base: number;
  if (d === q) base = 0.95;
  else if (d.startsWith(q) || q.startsWith(d)) base = 0.85;
  else {
    const qTokens = q.split(' ');
    const dTokens = new Set(d.split(' '));
    const overlap = qTokens.filter((t) => dTokens.has(t)).length / qTokens.length;
    base = 0.4 + overlap * 0.4; // 0.4–0.8
  }

  // Generic reference foods are more trustworthy than branded packaged items.
  const isGeneric = dataType === 'Foundation' || dataType === 'SR Legacy';
  const adjusted = isGeneric ? base : base - 0.1;
  return Math.max(0, Math.min(1, Number(adjusted.toFixed(2))));
}

function scaleMacros(per100g: Macros, grams: number): Macros {
  const f = grams / 100;
  return {
    kcal: Math.round(per100g.kcal * f),
    protein: Number((per100g.protein * f).toFixed(1)),
    carbs: Number((per100g.carbs * f).toFixed(1)),
    fat: Number((per100g.fat * f).toFixed(1)),
  };
}

function toMatch(food: RawFood, query: string): NutritionMatch {
  const per100g = mapFoodNutrients(food.foodNutrients);
  const brand = food.brandName || food.brandOwner || undefined;
  const match: NutritionMatch = {
    fdcId: food.fdcId,
    description: food.description,
    dataType: food.dataType ?? 'Unknown',
    brand,
    per100g,
    confidence: scoreMatch(query, food.description, food.dataType),
    sourceRef: `USDA FDC #${food.fdcId}`,
  };
  if (food.servingSize && food.servingSizeUnit?.toLowerCase() === 'g') {
    match.serving = {
      size: food.servingSize,
      unit: 'g',
      macros: scaleMacros(per100g, food.servingSize),
    };
  }
  return match;
}

/**
 * Search USDA FDC and return the top matches, ranked by name-match confidence.
 * Throws if no USDA key is configured — the agent surfaces this to the user.
 */
export async function searchFood(query: string): Promise<NutritionMatch[]> {
  const apiKey = await getKey('usda');
  if (!apiKey) {
    throw new Error('No USDA FoodData Central API key configured (add one in Settings).');
  }

  const url = `${SEARCH_URL}?query=${encodeURIComponent(query)}&pageSize=5&api_key=${apiKey}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`USDA lookup failed (${res.status}).`);
  }
  const data = (await res.json()) as { foods?: RawFood[] };
  const foods = data.foods ?? [];
  return foods
    .map((f) => toMatch(f, query))
    .sort((a, b) => b.confidence - a.confidence);
}
