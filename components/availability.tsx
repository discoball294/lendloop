import { addDays, formatDate, formatRange } from "@/lib/dates";

type Range = { startDate: string; endDate: string };
const DAYS = 14;

function weekday(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "narrow", timeZone: "UTC" });
}

// Shows the next two weeks only when something is booked. The text says the same for screen readers.
export function Availability({ booked, available, today }: { booked: Range[]; available: boolean; today: string }) {
  const days = Array.from({ length: DAYS }, (_, index) => addDays(today, index));
  const late = booked.some((range) => range.endDate < today);
  const taken = (day: string) => late || booked.some((range) => range.startDate <= day && day <= range.endDate);
  const upcoming = booked.filter((range) => range.endDate >= today && range.startDate <= days[DAYS - 1]);
  const detail = late
    ? "Late, not back yet"
    : upcoming.length === 0
      ? "Free for the next 14 days"
      : `Booked ${upcoming.map((range) => formatRange(range.startDate, range.endDate)).join(", ")}`;

  return (
    <div>
      <p><strong>{available ? "Available today" : "Out today"}</strong></p>
      <p className="text-sm">{detail}</p>
      {days.some(taken) && (
        <div aria-hidden="true" className="mt-2">
          <div className="flex">
            {days.map((day) => (
              <span key={day} title={formatDate(day)} className={taken(day) ? "day taken" : "day"}>
                <span>{weekday(day)}</span>
                <b>{Number(day.slice(8))}</b>
              </span>
            ))}
          </div>
          <p className="mt-1 text-sm">{formatDate(days[0])} to {formatDate(days[DAYS - 1])}. Dark days are booked.</p>
        </div>
      )}
    </div>
  );
}
