import { Target } from "lucide-react";
import { PERSONAL } from "../../shared/achievements";
import { ACTIVITY_LABEL, type Participant } from "../../shared/model";
import { duration, goalAmount, goalValue, newestFirst } from "../../shared/stats";
import { useMe } from "../data/family";
import { go, openSheet, useView } from "../lib/router";
import { ActivityIcon } from "../ui/ActivityIcon";
import { Avatar } from "../ui/Avatar";
import { Calendar } from "../ui/Calendar";
import { PageHead } from "../ui/PageHead";
import { BadgeGrid, Button, Figures, Section, SessionRow } from "../ui/parts";

const RADIUS = 52;
const AROUND = 2 * Math.PI * RADIUS;

function GoalCard({ who, own }: { who: Participant; own: boolean }) {
  const { stats } = useMe();
  const person = stats.people.get(who.id);
  if (!person) return null;
  if (!who.goal) {
    if (!own) return null;
    return (
      <div className="goal-none card">
        <Target size={28} aria-hidden="true" />
        <p>Want something to aim for?</p>
        <Button kind="forest" onClick={() => openSheet({ name: "goal" })}>
          Set a goal
        </Button>
      </div>
    );
  }
  const value = goalValue(who.goal, person);
  const reached = value >= who.goal.target;
  const share = Math.min(1, value / who.goal.target);
  const amount = who.goal.type === "minutes" ? duration(value) : String(value);
  return (
    <div className="goal-card">
      <svg viewBox="0 0 128 128" className="goal-ring" role="img" aria-label={`${goalAmount(who.goal, value)}, against a goal of ${goalAmount(who.goal, who.goal.target)}`}>
        <circle className="goal-track" cx="64" cy="64" r={RADIUS} />
        {share > 0 && (
          <circle
            className="goal-fill"
            cx="64"
            cy="64"
            r={RADIUS}
            strokeDasharray={`${share * AROUND} ${AROUND}`}
            transform="rotate(-90 64 64)"
          />
        )}
        <text x="64" y="66" textAnchor="middle" dominantBaseline="middle" data-long={amount.length > 4 || undefined}>
          {amount}
        </text>
      </svg>
      <div className="goal-words">
        <h2>{reached ? "Goal reached" : own ? "Your goal" : `${who.name}’s goal`}</h2>
        <p>{goalAmount(who.goal, who.goal.target)}</p>
        {own && (
          <button type="button" className="goal-change" onClick={() => openSheet({ name: "goal" })}>
            Change
          </button>
        )}
      </div>
    </div>
  );
}

/** One person's challenge, measured only against themselves. */
export function Progress() {
  const { me, participants, person, stats, earned, activities, progress } = useMe();
  const view = useView();
  const who = person(view.person ?? me.id) ?? me;
  const own = who.id === me.id;
  const theirs = stats.people.get(who.id);
  if (!theirs) return null;
  const history = newestFirst(activities.filter((a) => a.participantIds.includes(who.id)));

  return (
    <>
      <PageHead title={own ? "Your progress" : who.name} />
      <div className="page">
        <fieldset className="filter-people">
          <legend className="visually-hidden">Whose progress</legend>
          {participants.map((p) => (
            <label key={p.id} title={p.name}>
              <input type="radio" name="person" checked={p.id === who.id} onChange={() => go("/progress", p.id === me.id ? null : p.id)} aria-label={p.name} />
              <Avatar person={p} size={40} />
            </label>
          ))}
        </fieldset>

        <GoalCard who={who} own={own} />

        <Figures
          items={[
            { value: theirs.workouts, label: theirs.workouts === 1 ? "Workout" : "Workouts" },
            { value: theirs.activeDays, label: theirs.activeDays === 1 ? "Active day" : "Active days" },
            { value: duration(theirs.minutes), label: "Active time" },
          ]}
        />

        <Section title="Calendar">
          <div className="card">
            <Calendar personId={who.id} />
          </div>
        </Section>

        {theirs.types.length > 0 && (
          <Section title={theirs.types.length === 1 ? "One activity type" : `${theirs.types.length} activity types`}>
            <ul className="type-chips">
              {theirs.types.map((t) => (
                <li key={t}>
                  <ActivityIcon type={t} size={20} /> {ACTIVITY_LABEL[t]}
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title="Achievements">
          <BadgeGrid all={PERSONAL} earned={earned.filter((e) => e.participantId === who.id)} />
        </Section>

        <Section title="History">
          {history.length > 0 ? (
            <ul className="sessions card">
              {history.map((a) => (
                <SessionRow key={a.id} activity={a} showDay showPeople={a.mode === "family"} />
              ))}
            </ul>
          ) : (
            <div className="blank">
              <p>{progress.phase === "before" ? "This fills in once the challenge starts." : own ? "Your workouts will show here." : `${who.name}’s workouts will show here.`}</p>
            </div>
          )}
        </Section>
      </div>
    </>
  );
}
