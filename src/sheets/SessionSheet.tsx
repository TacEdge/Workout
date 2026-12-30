import { useEffect, useState } from "react";
import { Hand, Pencil, Trash2 } from "lucide-react";
import { longDay } from "../../shared/dates";
import { ACTIVITY_LABEL, EFFORT_LABEL, mayCorrect } from "../../shared/model";
import { duration, nameList } from "../../shared/stats";
import { describe, useMe } from "../data/family";
import { closeSheet, openSheet } from "../lib/router";
import { ActivityIcon } from "../ui/ActivityIcon";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/parts";
import { Sheet } from "../ui/Sheet";
import { toast } from "../ui/toast";

/** One session in full, and the place to correct or delete it. */
export function SessionSheet({ id }: { id: string }) {
  const { activities, participants, person, me, highFive, remove } = useMe();
  const activity = activities.find((a) => a.id === id);
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Deleted here or on someone else's phone: there is nothing left to show.
  useEffect(() => {
    if (!activity) closeSheet();
  }, [activity]);
  if (!activity) return null;

  const people = participants.filter((p) => activity.participantIds.includes(p.id));
  const fans = participants.filter((p) => activity.highFives.includes(p.id)).map((p) => p.name);
  const mine = activity.highFives.includes(me.id);

  const erase = async (): Promise<void> => {
    setDeleting(true);
    setProblem(null);
    const result = await remove(activity.id);
    setDeleting(false);
    if (result.state === "saved") toast("plain", "Deleted", describe(activity));
    else setProblem(result.state === "refused" ? result.message : "Not deleted. There is no connection. Try again when you are back online.");
  };

  return (
    <Sheet title={ACTIVITY_LABEL[activity.type]}>
      <div className="detail">
        <div className="detail-lead">
          <span className="detail-icon">
            <ActivityIcon type={activity.type} size={34} />
          </span>
          <div>
            <b>{duration(activity.minutes)}</b>
            <span>{longDay(activity.date)}</span>
          </div>
        </div>
        <ul className="detail-people">
          {people.map((p) => (
            <li key={p.id}>
              <Avatar person={p} size={36} /> {p.name}
            </li>
          ))}
        </ul>
        {activity.note && <p className="detail-note">{activity.note}</p>}
        <dl className="detail-facts">
          {activity.mode === "family" && (
            <div>
              <dt>Done</dt>
              <dd>Together</dd>
            </div>
          )}
          {activity.effort && (
            <div>
              <dt>Effort</dt>
              <dd>{EFFORT_LABEL[activity.effort]}</dd>
            </div>
          )}
          {!(people.length === 1 && activity.recordedBy === people[0]?.id) && (
            <div>
              <dt>Logged by</dt>
              <dd>{person(activity.recordedBy)?.name}</dd>
            </div>
          )}
          {fans.length > 0 && (
            <div>
              <dt>High fives</dt>
              <dd>{nameList(fans, Infinity)}</dd>
            </div>
          )}
        </dl>
        {problem && (
          <p className="form-problem" role="alert">
            {problem}
          </p>
        )}
        {asking ? (
          <div className="confirm" role="group" aria-label="Delete this activity?">
            <p>{people.length > 1 ? `Delete this for all ${people.length} people?` : "Delete this activity?"}</p>
            <div className="button-pair">
              <Button kind="outline" onClick={() => setAsking(false)} disabled={deleting}>
                Keep it
              </Button>
              <Button kind="danger" onClick={() => void erase()} disabled={deleting}>
                {deleting ? "Deleting" : "Delete"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="detail-acts">
            {!activity.participantIds.includes(me.id) && (
              <Button kind={mine ? "outline" : "lime"} aria-pressed={mine} onClick={() => void highFive(activity.id, !mine)}>
                <Hand size={22} aria-hidden="true" /> {mine ? "High five given" : "High five"}
              </Button>
            )}
            {mayCorrect(activity, me.id) && (
              <div className="button-pair">
                <Button kind="outline" onClick={() => openSheet({ name: "log", edit: activity })}>
                  <Pencil size={18} aria-hidden="true" /> Edit
                </Button>
                <Button kind="outline" onClick={() => setAsking(true)}>
                  <Trash2 size={18} aria-hidden="true" /> Delete
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
