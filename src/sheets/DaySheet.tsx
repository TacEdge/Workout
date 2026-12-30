import { longDay } from "../../shared/dates";
import { useMe } from "../data/family";
import { openSheet } from "../lib/router";
import { Button, SessionRow } from "../ui/parts";
import { Sheet } from "../ui/Sheet";

/** What one person did on one day. */
export function DaySheet({ personId, day }: { personId: string; day: string }) {
  const { person, stats, me } = useMe();
  const who = person(personId);
  const sessions = stats.people.get(personId)?.byDay.get(day) ?? [];
  return (
    <Sheet title={longDay(day)}>
      {sessions.length > 0 ? (
        <ul className="sessions">
          {sessions.map((a) => (
            <SessionRow key={a.id} activity={a} />
          ))}
        </ul>
      ) : (
        <p className="empty">{personId === me.id ? "You have nothing logged for this day." : `${who?.name ?? "They"} has nothing logged for this day.`}</p>
      )}
      {personId === me.id && (
        <Button kind={sessions.length ? "outline" : "lime"} onClick={() => openSheet({ name: "log", day })}>
          {sessions.length ? "Add another" : "Add an activity"}
        </Button>
      )}
    </Sheet>
  );
}
