import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import * as schema from './schema';

/**
 * On-device SQLite source of truth.
 * `enableChangeListener` powers Drizzle's `useLiveQuery` so screens re-render
 * automatically when rows change.
 */
export const expoDb = openDatabaseSync('savor.db', { enableChangeListener: true });

export const db = drizzle(expoDb, { schema });

export { schema };
