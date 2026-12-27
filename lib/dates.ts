const DAY_MS = 24 * 60 * 60 * 1000;

export function localToday(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function formatDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

// Adds the year when a range is not entirely in the current one.
export function formatRange(start: string, end: string): string {
  const year = localToday().slice(0, 4);
  const show = (date: string) => (start.startsWith(year) && end.startsWith(year) ? formatDate(date) : `${formatDate(date)} ${date.slice(0, 4)}`);
  return start === end ? show(start) : `${show(start)} to ${show(end)}`;
}

export function timeAgo(time: number): string {
  const days = Math.floor((Date.now() - time) / DAY_MS);
  if (days <= 0) return "today";
  return days === 1 ? "yesterday" : `${days} days ago`;
}
