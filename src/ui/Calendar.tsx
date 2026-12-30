import { dayOfMonth, longDay, weekdayIndex } from "../../shared/dates";
import { activities } from "../../shared/words";
import { useMe } from "../data/family";
import { openSheet } from "../lib/router";

const HEADS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** One person's challenge as a wall calendar, Monday first. */
export function Calendar({ personId }: { personId: string }) {
  const { progress, stats, today } = useMe();
  const person = stats.people.get(personId);
  const lead = (weekdayIndex(progress.days[0] ?? today) + 6) % 7;
  return (
    <div className="calendar">
      {HEADS.map((h) => (
        <span key={h} className="calendar-head" aria-hidden="true">
          {h}
        </span>
      ))}
      {progress.days.map((d, i) => {
        const count = person?.byDay.get(d)?.length ?? 0;
        const place = i === 0 ? { gridColumnStart: lead + 1 } : undefined;
        if (d > today) {
          return (
            <span key={d} className="calendar-day" data-state="future" style={place}>
              {dayOfMonth(d)}
            </span>
          );
        }
        return (
          <button
            key={d}
            type="button"
            className="calendar-day"
            style={place}
            data-state={count ? "active" : "quiet"}
            data-today={d === today || undefined}
            aria-label={`${longDay(d)}: ${count ? activities(count) : "nothing logged"}`}
            onClick={() => openSheet({ name: "day", personId, day: d })}
          >
            {dayOfMonth(d)}
            {count > 0 && (
              <span className="calendar-dots" aria-hidden="true">
                {Array.from({ length: Math.min(count, 4) }, (_, n) => (
                  <i key={n} />
                ))}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
