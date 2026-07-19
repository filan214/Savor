import { eq } from 'drizzle-orm';

import { db } from './client';
import { days, messages, type Day, type Message } from './schema';

/**
 * Ensure a `days` row exists for the given 'YYYY-MM-DD' key, creating it if
 * missing, and return it. Idempotent — safe to call on every day-thread open.
 */
export async function ensureDay(dateKey: string): Promise<Day> {
  await db.insert(days).values({ date: dateKey }).onConflictDoNothing();
  const [row] = await db.select().from(days).where(eq(days.date, dateKey)).limit(1);
  return row;
}

export async function addMessage(
  dayId: number,
  role: Message['role'],
  content: string,
): Promise<void> {
  const trimmed = content.trim();
  if (!trimmed) return;
  await db.insert(messages).values({ dayId, role, content: trimmed });
}
