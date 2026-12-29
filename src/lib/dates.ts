import type { Day } from './types';

export function toDay(ms: number): Day {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function formatDay(day: Day, withYear = true): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`));
}

/** "between Dec 1 and Dec 28, 2026", or "on Dec 28, 2026" when both exports share a day. */
export function formatWindow(from: Day, to: Day): string {
  if (from === to) return `on ${formatDay(to)}`;
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  return `between ${formatDay(from, !sameYear)} and ${formatDay(to)}`;
}
