/** Date helpers. All day keys are local-time 'YYYY-MM-DD' strings. */

/** Local calendar date as 'YYYY-MM-DD' (not UTC — matches the user's day). */
export function todayKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateKey(key: string | undefined | null): key is string {
  return typeof key === 'string' && DATE_KEY_RE.test(key);
}

/** Human-friendly label, e.g. "Mon, Jul 19". */
export function formatDateLabel(key: string): string {
  if (!isValidDateKey(key)) return key;
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}
