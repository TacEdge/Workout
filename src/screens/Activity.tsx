import { useMemo, useState } from "react";
import { relativeDay, shortDay } from "../../shared/dates";
import type { Activity as Session } from "../../shared/model";
import { newestFirst } from "../../shared/stats";
import { useMe } from "../data/family";
import { openSheet } from "../lib/router";
import { Avatar } from "../ui/Avatar";
import { Button, SessionRow } from "../ui/parts";
import { PageHead } from "../ui/PageHead";

/** Everything the family has done, newest first. */
export function Activity() {
  const { activities, participants, progress, today, person } = useMe();
  const [who, setWho] = useState<string | null>(null);
  const [day, setDay] = useState("");

  const days = useMemo(() => {
    const shown = newestFirst(activities).filter((a) => (!who || a.participantIds.includes(who)) && (!day || a.date === day));
    const groups: { day: string; sessions: Session[] }[] = [];
    for (const a of shown) {
      const last = groups[groups.length - 1];
      if (last?.day === a.date) last.sessions.push(a);
      else groups.push({ day: a.date, sessions: [a] });
    }
    return groups;
  }, [activities, who, day]);

  const past = progress.days.filter((d) => d <= today).reverse();
  const filtered = who !== null || day !== "";

  return (
    <>
      <PageHead title="Activity" />
      <div className="page">
        {activities.length > 0 && (
          <div className="filters">
            <fieldset className="filter-people">
              <legend className="visually-hidden">Show</legend>
              <label>
                <input type="radio" name="who" checked={who === null} onChange={() => setWho(null)} />
                <span className="filter-all">All</span>
              </label>
              {participants.map((p) => (
                <label key={p.id} title={p.name}>
                  <input type="radio" name="who" checked={who === p.id} onChange={() => setWho(p.id)} aria-label={p.name} />
                  <Avatar person={p} size={40} />
                </label>
              ))}
            </fieldset>
            <label className="filter-day" data-chosen={day ? true : undefined}>
              <span className="visually-hidden">Day</span>
              <select value={day} onChange={(event) => setDay(event.target.value)}>
                <option value="">Every day</option>
                {past.map((d) => (
                  <option key={d} value={d}>
                    {relativeDay(d, today) === shortDay(d) ? shortDay(d) : `${relativeDay(d, today)}, ${shortDay(d)}`}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        {days.map((g) => (
          <section key={g.day} className="section">
            <header className="section-head">
              <h2>{relativeDay(g.day, today)}</h2>
              {relativeDay(g.day, today) !== shortDay(g.day) && <span>{shortDay(g.day)}</span>}
            </header>
            <ul className="sessions card">
              {g.sessions.map((a) => (
                <SessionRow key={a.id} activity={a} />
              ))}
            </ul>
          </section>
        ))}
        {days.length === 0 && (
          <div className="blank">
            <p>
              {filtered
                ? `${who ? `${person(who)?.name ?? ""} has nothing` : "Nothing is"} logged${day ? ` for ${relativeDay(day, today).replace(/^[TY]/, (c) => c.toLowerCase())}` : " yet"}.`
                : progress.phase === "before"
                  ? "Workouts will show here once the challenge starts."
                  : "No workouts yet. Be the first."}
            </p>
            {filtered ? (
              <Button
                kind="outline"
                onClick={() => {
                  setWho(null);
                  setDay("");
                }}
              >
                Show everything
              </Button>
            ) : (
              progress.phase !== "before" && <Button onClick={() => openSheet({ name: "log" })}>Log workout</Button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
