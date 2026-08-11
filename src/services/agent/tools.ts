import { z } from 'zod';

import {
  computeDayTotals,
  deleteEntry,
  logEntry,
  queryHistory,
  updateEntry,
} from '@/db/queries';
import { enqueueEntryImage } from '@/services/images';
import { searchFood } from '@/services/nutrition';

/**
 * Agent toolset (IMPLEMENTATION_GUIDE §5). Each tool has:
 *  - an OpenAI function schema sent to the model, and
 *  - a zod schema that validates the model's arguments before any DB/USDA call.
 * This is the "structured JSON via tools, never markdown" guardrail from the PRD.
 */

/* ------------------------------------------------------- OpenAI schemas --- */

export type OpenAITool = {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
};

const macroProps = {
  kcal: { type: 'number', description: 'Calories for the portion.' },
  protein: { type: 'number', description: 'Protein grams for the portion.' },
  carbs: { type: 'number', description: 'Carbohydrate grams for the portion.' },
  fat: { type: 'number', description: 'Fat grams for the portion.' },
} as const;

export const TOOL_SCHEMAS: OpenAITool[] = [
  {
    type: 'function',
    function: {
      name: 'lookup_nutrition',
      description:
        'Search the USDA nutrition database for a food. Returns candidate matches with per-100g macros, optional serving info, and a confidence score. Call once per distinct food.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Clean food name without quantity, e.g. "fried egg".' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'log_food',
      description:
        'Add a food entry to today with macros already scaled to the portion the user ate.',
      parameters: {
        type: 'object',
        properties: {
          foodName: { type: 'string', description: 'Display name, e.g. "Fried eggs".' },
          portion: { type: 'string', description: 'Human portion, e.g. "2 eggs", "1 slice".' },
          ...macroProps,
          confidence: { type: 'number', description: 'Estimate confidence 0–1.' },
          sourceRef: { type: 'string', description: 'sourceRef from lookup_nutrition.' },
        },
        required: ['foodName'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_food',
      description: 'Edit an existing entry by id. Only include fields that change.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'number', description: 'Entry id from the CURRENTLY LOGGED context.' },
          patch: {
            type: 'object',
            properties: {
              foodName: { type: 'string' },
              portion: { type: 'string' },
              ...macroProps,
              confidence: { type: 'number' },
              sourceRef: { type: 'string' },
            },
          },
        },
        required: ['id', 'patch'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delete_food',
      description: 'Remove an entry by id.',
      parameters: {
        type: 'object',
        properties: { id: { type: 'number', description: 'Entry id to delete.' } },
        required: ['id'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'query_history',
      description:
        'Look up past entries across days. Filter by a named range and/or a food name.',
      parameters: {
        type: 'object',
        properties: {
          range: { type: 'string', enum: ['today', 'week', 'month'], description: 'Time window.' },
          food: { type: 'string', description: 'Food name to filter by.' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'compute_day_totals',
      description: "Get today's total calories and macros versus the goal.",
      parameters: { type: 'object', properties: {} },
    },
  },
];

/* ---------------------------------------------------------- zod schemas --- */

const macroFields = {
  kcal: z.number().nonnegative().optional(),
  protein: z.number().nonnegative().optional(),
  carbs: z.number().nonnegative().optional(),
  fat: z.number().nonnegative().optional(),
};

const ArgSchemas = {
  lookup_nutrition: z.object({ query: z.string().min(1) }),
  log_food: z.object({
    foodName: z.string().min(1),
    portion: z.string().optional(),
    ...macroFields,
    confidence: z.number().min(0).max(1).optional(),
    sourceRef: z.string().optional(),
  }),
  update_food: z.object({
    id: z.number().int(),
    patch: z.object({
      foodName: z.string().min(1).optional(),
      portion: z.string().optional(),
      ...macroFields,
      confidence: z.number().min(0).max(1).optional(),
      sourceRef: z.string().optional(),
    }),
  }),
  delete_food: z.object({ id: z.number().int() }),
  query_history: z.object({
    range: z.enum(['today', 'week', 'month']).optional(),
    food: z.string().optional(),
  }),
  compute_day_totals: z.object({}).optional(),
} as const;

export type ToolName = keyof typeof ArgSchemas;

export function isToolName(name: string): name is ToolName {
  return name in ArgSchemas;
}

/* ----------------------------------------------------------- execution --- */

export type ToolContext = { dayId: number };
export type ToolResult = Record<string, unknown>;

/**
 * Validate raw JSON tool arguments and execute the tool. Never throws for a bad
 * model call — validation/execution failures come back as `{ error }` so the
 * model can correct itself on the next turn.
 */
export async function executeTool(
  name: string,
  rawArgs: string,
  ctx: ToolContext,
): Promise<ToolResult> {
  if (!isToolName(name)) {
    return { error: `Unknown tool "${name}".` };
  }

  let parsed: unknown;
  try {
    parsed = rawArgs && rawArgs.trim() ? JSON.parse(rawArgs) : {};
  } catch {
    return { error: 'Arguments were not valid JSON.' };
  }

  const schema = ArgSchemas[name];
  const check = schema.safeParse(parsed);
  if (!check.success) {
    return { error: `Invalid arguments: ${check.error.issues.map((i) => i.message).join('; ')}` };
  }
  const args = check.data as any;

  try {
    switch (name) {
      case 'lookup_nutrition': {
        const matches = await searchFood(args.query);
        return {
          matches: matches.slice(0, 5).map((m) => ({
            description: m.description,
            dataType: m.dataType,
            brand: m.brand,
            per100g: m.per100g,
            serving: m.serving,
            confidence: m.confidence,
            sourceRef: m.sourceRef,
          })),
        };
      }
      case 'log_food': {
        const entry = await logEntry(ctx.dayId, args);
        // App-layer side effect (not an LLM tool): generate + attach the food
        // image asynchronously. Fire-and-forget so the agent loop never blocks
        // on image generation; the card swaps it in via live query when ready.
        void enqueueEntryImage(entry.id, entry.normalizedKey, entry.foodName);
        return {
          ok: true,
          entry: { id: entry.id, foodName: entry.foodName, kcal: entry.kcal },
        };
      }
      case 'update_food': {
        const entry = await updateEntry(args.id, args.patch);
        if (!entry) return { error: `No entry with id ${args.id}.` };
        return { ok: true, entry: { id: entry.id, foodName: entry.foodName, kcal: entry.kcal } };
      }
      case 'delete_food': {
        const deleted = await deleteEntry(args.id);
        return deleted ? { ok: true, deletedId: args.id } : { error: `No entry with id ${args.id}.` };
      }
      case 'query_history': {
        return { ...(await queryHistory(args ?? {})) };
      }
      case 'compute_day_totals': {
        return { ...(await computeDayTotals(ctx.dayId)) };
      }
      default:
        return { error: `Tool "${name}" is not implemented.` };
    }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Tool execution failed.' };
  }
}
