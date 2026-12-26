import { ConvexError } from "convex/values";

const DAY_MS = 24 * 60 * 60 * 1000;

export const MAX_LOAN_DAYS = 30;

/** Today as YYYY-MM-DD in UTC. ISO dates sort correctly as plain strings. */
export function utcToday(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

/** Rejects anything that is not a real calendar date, such as 2026-02-31. */
export function assertDate(value: string): void {
  const parsed = new Date(`${value}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(parsed.getTime()) ||
    utcToday(parsed.getTime()) !== value
  ) {
    throw new ConvexError("That is not a valid date.");
  }
}

/** Length of an inclusive range: the same start and end is one day. */
export function daysInclusive(start: string, end: string): number {
  return (Date.parse(end) - Date.parse(start)) / DAY_MS + 1;
}

export function overlaps(
  a: { startDate: string; endDate: string },
  b: { startDate: string; endDate: string },
): boolean {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}
