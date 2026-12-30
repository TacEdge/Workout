import { Check, Flag } from "lucide-react";
import { dayOfMonth, longDay, weekday } from "../../shared/dates";
import { activities } from "../../shared/words";
import { useMe } from "../data/family";
import { openSheet } from "../lib/router";
import { Avatar } from "./Avatar";

/** Everyone, every day. Each name sits above its own thirteen days, so it all fits on a small phone. */
export function Matrix() {
  const { participants, progress, stats, today } = useMe();
  return (
    <div className="matrix-card">
      <table className="matrix">
        <caption className="visually-hidden">Who was active on each day of the challenge</caption>
        <thead>
          <tr>
            {progress.days.map((d) => (
              <th key={d} scope="col" data-today={d === today || undefined}>
                <abbr title={longDay(d)}>
                  <span>{weekday(d).slice(0, 1)}</span>
                  <b>{dayOfMonth(d)}</b>
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        {participants.map((p) => {
          const person = stats.people.get(p.id);
          return (
            <tbody key={p.id}>
              <tr>
                <th colSpan={progress.days.length} scope="rowgroup" className="matrix-name">
                  <Avatar person={p} size={28} />
                  {p.name}
                </th>
              </tr>
              <tr>
                {progress.days.map((d) => {
                  const sessions = person?.byDay.get(d) ?? [];
                  if (d > today) {
                    return (
                      <td key={d}>
                        <span className="cell" data-state="future" />
                      </td>
                    );
                  }
                  const said = sessions.length ? activities(sessions.length) : "nothing logged";
                  return (
                    <td key={d} data-today={d === today || undefined}>
                      <button
                        type="button"
                        className="cell"
                        data-state={sessions.length ? "active" : "quiet"}
                        aria-label={`${p.name}, ${longDay(d)}: ${said}`}
                        onClick={() => openSheet({ name: "day", personId: p.id, day: d })}
                      >
                        {sessions.length > 0 && <Check size={15} strokeWidth={3.4} aria-hidden="true" />}
                      </button>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          );
        })}
        <tfoot>
          <tr>
            <th colSpan={progress.days.length} scope="rowgroup" className="matrix-name">
              Active each day
            </th>
          </tr>
          <tr>
            {progress.days.map((d) => {
              const count = stats.activeByDay.get(d)?.size ?? 0;
              const everyone = count === participants.length;
              return (
                <td key={d} data-everyone={everyone || undefined}>
                  {d > today ? "" : everyone ? <Flag size={14} aria-label={`Everyone, ${longDay(d)}`} /> : count}
                </td>
              );
            })}
          </tr>
        </tfoot>
      </table>
      <p className="legend">
        <span>
          <i data-state="active" /> Active
        </span>
        <span>
          <i data-state="quiet" /> Nothing logged
        </span>
        {progress.phase !== "complete" && (
          <span>
            <i data-state="future" /> To come
          </span>
        )}
        <span>
          <i data-state="everyone">
            <Flag size={10} aria-hidden="true" />
          </i>{" "}
          Everyone active
        </span>
      </p>
    </div>
  );
}
