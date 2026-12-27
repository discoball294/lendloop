import { ConvexError, v } from "convex/values";

export const categoryValidator = v.union(
  v.literal("power tools"),
  v.literal("hand tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("other"),
);

export const conditionValidator = v.union(v.literal("like new"), v.literal("good"), v.literal("worn"));

export const loanStatusValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
);

export const deliveryKindValidator = v.union(
  v.literal("requested"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
  v.literal("reminder"),
);

type ErrorCode = "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND" | "INVALID" | "CONFLICT";

export function fail(code: ErrorCode, message: string): never {
  throw new ConvexError({ code, message });
}

export function cleanText(value: string, field: string, max: number): string {
  const text = value.trim();
  if (text.length === 0) fail("INVALID", `${field} is required.`);
  if (text.length > max) fail("INVALID", `${field} must be ${max} characters or fewer.`);
  return text;
}

const DAY_MS = 24 * 60 * 60 * 1000;
export const MAX_LOAN_DAYS = 30;

// Dates are stored as YYYY-MM-DD, so string comparison is also date order.
export function utcDate(time = Date.now()): string {
  return new Date(time).toISOString().slice(0, 10);
}

function parseDate(value: string): number {
  const time = Date.parse(`${value}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(time) || utcDate(time) !== value) {
    fail("INVALID", "Use a real date.");
  }
  return time;
}

export function checkDateRange(startDate: string, endDate: string): void {
  const start = parseDate(startDate);
  const end = parseDate(endDate);
  if (end < start) fail("INVALID", "The return date must be on or after the start date.");
  if ((end - start) / DAY_MS + 1 > MAX_LOAN_DAYS) fail("INVALID", `Loans can last up to ${MAX_LOAN_DAYS} days.`);
  // One day of slack: it can still be yesterday for a neighbour west of UTC.
  if (startDate < utcDate(Date.now() - DAY_MS)) fail("INVALID", "The start date has already passed.");
}

type Range = { startDate: string; endDate: string };

// Both end dates are inclusive. A late tool blocks new loans until it is back.
export function blocksRange(approved: Range, wanted: Range, today = utcDate()): boolean {
  const heldUntil = approved.endDate < today ? "9999-12-31" : approved.endDate;
  return approved.startDate <= wanted.endDate && wanted.startDate <= heldUntil;
}
