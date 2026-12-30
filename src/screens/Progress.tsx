import { Target } from "lucide-react";
import { PERSONAL } from "../../shared/achievements";
import { ACTIVITY_LABEL, type Goal, type Participant } from "../../shared/model";
import { duration, goalAmount, goalValue, newestFirst } from "../../shared/stats";
import { activityLabel } from "../../shared/words";
import { useMe } from "../data/family";
import { go, openSheet, useView } from "../lib/router";
import { ActivityIcon } from "../ui/ActivityIcon";
import { Calendar } from "../ui/Calendar";
import { PageHead } from "../ui/PageHead";
import { BadgeGrid, Figures, PersonTabs, Section, SessionRow } from "../ui/parts";

const RADIUS = 20;
const AROUND = 2 * Math.PI * RADIUS;

/** "6 of 7 active days", "3 h 45 of 5 h" */
const goalSoFar = (goal: Pick<Goal, "type">, value: number, target: number): string =>
  goal.type === "minutes" ? `${duration(value)} of ${duration(target)}` : `${value} of ${goalAmount(goal, target)}`;

/** A goal someone chose for themselves: there if they want it, and never the first thing on the page. */
function GoalCard({ who, own }: { who: Participant; own: boolean }) {
  const { stats } = useMe();
  const person = stats.people.get(who.id);
  if (!person || !who.goal) return null;
  const value = goalValue(who.goal, person);
  const reached = value >= who.goal.target;
  const share = Math.min(1, value / who.goal.target);
  return (
    <div className="goal-card card" data-reached={reached || undefined}>
      <svg viewBox="0 0 56 56" className="goal-ring" role="img" aria-label={`${goalAmount(who.goal, value)}, against a goal of ${goalAmount(who.goal, who.goal.target)}`}>
        <circle className="goal-ground" cx="28" cy="28" r="28" />
        <circle className="goal-track" cx="28" cy="28" r={RADIUS} />
        {share > 0 && <circle className="goal-fill" cx="28" cy="28" r={RADIUS} strokeDasharray={`${share * AROUND} ${AROUND}`} transform="rotate(-90 28 28)" />}
        {reached && <path className="goal-tick" d="M19.5 28.5l6 6 11-12.5" />}
      </svg>
      <div className="goal-words">
        <h2>{reached ? "Goal reached" : own ? "My goal" : `${who.name}’s goal`}</h2>
        <p>{reached ? goalAmount(who.goal, who.goal.target) : goalSoFar(who.goal, value, who.goal.target)}</p>
      </div>
      {own && (
        <button type="button" className="more" onClick={() => openSheet({ name: "goal" })}>
          Change
        </button>
      )}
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
      <PageHead title={own ? "My progress" : `${who.name}’s progress`} />
      <div className="page">
        <PersonTabs name="person" label="Whose progress" people={participants} value={who.id} onChange={(id) => go("/progress", id === me.id ? null : id)} />

        <div className="lead">
          <Figures
            items={[
              { value: theirs.activeDays, label: theirs.activeDays === 1 ? "Active day" : "Active days" },
              { value: theirs.workouts, label: activityLabel(theirs.workouts) },
              { value: duration(theirs.minutes), label: "Active time" },
            ]}
          />
          <GoalCard who={who} own={own} />
        </div>

        <Section title="Calendar">
          <div className="card">
            <Calendar personId={who.id} />
          </div>
          {own && !who.goal && (
            <div className="offer card">
              <button type="button" className="offer-act" onClick={() => openSheet({ name: "goal" })}>
                <Target size={22} aria-hidden="true" />
                <span>Set a goal, if you like</span>
              </button>
            </div>
          )}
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
              <p>{progress.phase === "before" ? "This fills in once the challenge starts." : own ? "Your activities will show here." : `${who.name}’s activities will show here.`}</p>
            </div>
          )}
        </Section>
      </div>
    </>
  );
}
