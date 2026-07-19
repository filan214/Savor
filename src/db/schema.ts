import { sql } from 'drizzle-orm';
import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Savor data model (PRD §6, IMPLEMENTATION_GUIDE §3).
 * SQLite on-device is the source of truth. Money/macro values are `real`;
 * timestamps are epoch-ms integers.
 */

/** One row per calendar day. A day is a chat thread. */
export const days = sqliteTable('days', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  /** 'YYYY-MM-DD', unique — the natural key used across routing. */
  date: text('date').notNull().unique(),
  goalTargetKcal: integer('goal_target_kcal'),
  /** JSON string: { protein, carbs, fat } target grams. */
  macroTargets: text('macro_targets', { mode: 'json' }).$type<MacroTargets | null>(),
});

/** Chat messages within a day thread. */
export const messages = sqliteTable('messages', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dayId: integer('day_id')
    .notNull()
    .references(() => days.id, { onDelete: 'cascade' }),
  role: text('role', { enum: ['user', 'assistant', 'tool'] }).notNull(),
  content: text('content').notNull(),
  createdAt: integer('created_at')
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

/** A single logged food item. */
export const entries = sqliteTable('entries', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  dayId: integer('day_id')
    .notNull()
    .references(() => days.id, { onDelete: 'cascade' }),
  foodName: text('food_name').notNull(),
  /** Deterministic key (lib/normalize) driving image reuse + de-dup. */
  normalizedKey: text('normalized_key').notNull(),
  portion: text('portion'),
  kcal: real('kcal'),
  protein: real('protein'),
  carbs: real('carbs'),
  fat: real('fat'),
  /** 0–1 estimate honesty signal, surfaced on the card. */
  confidence: real('confidence'),
  imageLocalUri: text('image_local_uri'),
  /** Provenance, e.g. USDA FDC id. */
  sourceRef: text('source_ref'),
  createdAt: integer('created_at')
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

/** Generated food images, keyed by normalized food name for reuse. */
export const imageCache = sqliteTable('image_cache', {
  normalizedKey: text('normalized_key').primaryKey(),
  localUri: text('local_uri').notNull(),
  promptUsed: text('prompt_used'),
  createdAt: integer('created_at')
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
});

export type MacroTargets = { protein: number; carbs: number; fat: number };

export type Day = typeof days.$inferSelect;
export type NewDay = typeof days.$inferInsert;
export type Message = typeof messages.$inferSelect;
export type NewMessage = typeof messages.$inferInsert;
export type Entry = typeof entries.$inferSelect;
export type NewEntry = typeof entries.$inferInsert;
export type ImageCacheRow = typeof imageCache.$inferSelect;
