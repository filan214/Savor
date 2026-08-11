import { and, desc, eq, gte, like, sql } from 'drizzle-orm';

import { normalizeFoodKey } from '@/lib/normalize';
import { db } from './client';
import {
  days,
  entries,
  imageCache,
  messages,
  type Day,
  type Entry,
  type MacroTargets,
  type Message,
} from './schema';

/* ------------------------------------------------------------------ days --- */

/**
 * Ensure a `days` row exists for the given 'YYYY-MM-DD' key, creating it if
 * missing, and return it. Idempotent — safe to call on every day-thread open.
 */
export async function ensureDay(dateKey: string): Promise<Day> {
  await db.insert(days).values({ date: dateKey }).onConflictDoNothing();
  const [row] = await db.select().from(days).where(eq(days.date, dateKey)).limit(1);
  return row;
}

export async function getDayById(dayId: number): Promise<Day | undefined> {
  const [row] = await db.select().from(days).where(eq(days.id, dayId)).limit(1);
  return row;
}

/* -------------------------------------------------------------- messages --- */

export async function addMessage(
  dayId: number,
  role: Message['role'],
  content: string,
): Promise<void> {
  const trimmed = content.trim();
  if (!trimmed) return;
  await db.insert(messages).values({ dayId, role, content: trimmed });
}

/** Recent thread history for agent context, oldest-first. */
export async function getRecentMessages(dayId: number, limit = 20): Promise<Message[]> {
  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.dayId, dayId))
    .orderBy(desc(messages.createdAt))
    .limit(limit);
  return rows.reverse();
}

/* --------------------------------------------------------------- entries --- */

export type EntryInput = {
  foodName: string;
  portion?: string | null;
  kcal?: number | null;
  protein?: number | null;
  carbs?: number | null;
  fat?: number | null;
  confidence?: number | null;
  sourceRef?: string | null;
};

/** Insert a logged food. `normalizedKey` is derived (image reuse + de-dup). */
export async function logEntry(dayId: number, input: EntryInput): Promise<Entry> {
  const [row] = await db
    .insert(entries)
    .values({
      dayId,
      foodName: input.foodName,
      normalizedKey: normalizeFoodKey(input.foodName),
      portion: input.portion ?? null,
      kcal: input.kcal ?? null,
      protein: input.protein ?? null,
      carbs: input.carbs ?? null,
      fat: input.fat ?? null,
      confidence: input.confidence ?? null,
      sourceRef: input.sourceRef ?? null,
    })
    .returning();
  return row;
}

/** All entries for a day, oldest-first (thread order + agent context). */
export async function getDayEntries(dayId: number): Promise<Entry[]> {
  return db
    .select()
    .from(entries)
    .where(eq(entries.dayId, dayId))
    .orderBy(entries.createdAt);
}

export type EntryPatch = Partial<EntryInput>;

export async function updateEntry(id: number, patch: EntryPatch): Promise<Entry | undefined> {
  const values: Record<string, unknown> = {};
  if (patch.foodName !== undefined) {
    values.foodName = patch.foodName;
    values.normalizedKey = normalizeFoodKey(patch.foodName);
  }
  for (const k of ['portion', 'kcal', 'protein', 'carbs', 'fat', 'confidence', 'sourceRef'] as const) {
    if (patch[k] !== undefined) values[k] = patch[k];
  }
  if (Object.keys(values).length === 0) {
    const [row] = await db.select().from(entries).where(eq(entries.id, id)).limit(1);
    return row;
  }
  const [row] = await db.update(entries).set(values).where(eq(entries.id, id)).returning();
  return row;
}

export async function deleteEntry(id: number): Promise<boolean> {
  const rows = await db.delete(entries).where(eq(entries.id, id)).returning({ id: entries.id });
  return rows.length > 0;
}

/** Attach a generated image URI to an entry (used by the Phase 2 image pipeline). */
export async function setEntryImage(id: number, imageLocalUri: string): Promise<void> {
  await db.update(entries).set({ imageLocalUri }).where(eq(entries.id, id));
}

/* ----------------------------------------------------------- image cache --- */

/** Cached image URI for a normalized food key, or null on miss. */
export async function getCachedImage(normalizedKey: string): Promise<string | null> {
  const [row] = await db
    .select()
    .from(imageCache)
    .where(eq(imageCache.normalizedKey, normalizedKey))
    .limit(1);
  return row?.localUri ?? null;
}

export async function cacheImage(
  normalizedKey: string,
  localUri: string,
  promptUsed: string,
): Promise<void> {
  await db
    .insert(imageCache)
    .values({ normalizedKey, localUri, promptUsed })
    .onConflictDoUpdate({
      target: imageCache.normalizedKey,
      set: { localUri, promptUsed },
    });
}

/* ---------------------------------------------------------------- totals --- */

export type DayTotals = {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  entryCount: number;
  goalTargetKcal: number | null;
  macroTargets: MacroTargets | null;
};

export async function computeDayTotals(dayId: number): Promise<DayTotals> {
  const [agg] = await db
    .select({
      kcal: sql<number>`coalesce(sum(${entries.kcal}), 0)`,
      protein: sql<number>`coalesce(sum(${entries.protein}), 0)`,
      carbs: sql<number>`coalesce(sum(${entries.carbs}), 0)`,
      fat: sql<number>`coalesce(sum(${entries.fat}), 0)`,
      entryCount: sql<number>`count(*)`,
    })
    .from(entries)
    .where(eq(entries.dayId, dayId));

  const day = await getDayById(dayId);
  return {
    kcal: Math.round(agg?.kcal ?? 0),
    protein: Math.round(agg?.protein ?? 0),
    carbs: Math.round(agg?.carbs ?? 0),
    fat: Math.round(agg?.fat ?? 0),
    entryCount: agg?.entryCount ?? 0,
    goalTargetKcal: day?.goalTargetKcal ?? null,
    macroTargets: (day?.macroTargets as MacroTargets | null) ?? null,
  };
}

/* --------------------------------------------------------------- history --- */

const RANGE_DAYS: Record<string, number> = { today: 1, week: 7, month: 30 };

function rangeCutoffDate(range?: string): string | null {
  if (!range) return null;
  const days = RANGE_DAYS[range.toLowerCase().trim()];
  if (!days) return null;
  const d = new Date();
  d.setDate(d.getDate() - (days - 1));
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export type HistoryResult = {
  totals: { kcal: number; protein: number; carbs: number; fat: number };
  count: number;
  items: { foodName: string; date: string; kcal: number | null; protein: number | null }[];
};

/**
 * Cross-day history for the `query_history` tool. Optionally filtered by a
 * normalized food name and/or a named range ('today' | 'week' | 'month').
 */
export async function queryHistory(opts: {
  range?: string;
  food?: string;
}): Promise<HistoryResult> {
  const conditions = [];
  const cutoff = rangeCutoffDate(opts.range);
  if (cutoff) conditions.push(gte(days.date, cutoff));
  if (opts.food) {
    const key = normalizeFoodKey(opts.food);
    if (key) conditions.push(like(entries.normalizedKey, `%${key}%`));
  }

  const rows = await db
    .select({
      foodName: entries.foodName,
      date: days.date,
      kcal: entries.kcal,
      protein: entries.protein,
      carbs: entries.carbs,
      fat: entries.fat,
    })
    .from(entries)
    .innerJoin(days, eq(entries.dayId, days.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(days.date), desc(entries.createdAt))
    .limit(200);

  const totals = rows.reduce(
    (acc, r) => ({
      kcal: acc.kcal + (r.kcal ?? 0),
      protein: acc.protein + (r.protein ?? 0),
      carbs: acc.carbs + (r.carbs ?? 0),
      fat: acc.fat + (r.fat ?? 0),
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );

  return {
    totals: {
      kcal: Math.round(totals.kcal),
      protein: Math.round(totals.protein),
      carbs: Math.round(totals.carbs),
      fat: Math.round(totals.fat),
    },
    count: rows.length,
    items: rows.slice(0, 50).map((r) => ({
      foodName: r.foodName,
      date: r.date,
      kcal: r.kcal,
      protein: r.protein,
    })),
  };
}
