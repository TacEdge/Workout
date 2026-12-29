import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Hand } from "lucide-react";
import { ACHIEVEMENT_INFO, type AchievementInfo, type Earned } from "../../shared/achievements";
import { relativeDay } from "../../shared/dates";
import { ACTIVITY_LABEL, EFFORT_LABEL, type Activity, type Participant } from "../../shared/model";
import { duration, nameList } from "../../shared/stats";
import { useMe } from "../data/family";
import { openSheet } from "../lib/router";
import { ActivityIcon } from "./ActivityIcon";
import { Avatar, AvatarStack } from "./Avatar";
import { Badge } from "./Badge";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "lime" | "forest" | "outline" | "text" | "danger" };

export function Button({ kind = "lime", className = "", type = "button", ...props }: ButtonProps) {
  return <button type={type} className={`button button-${kind} ${className}`} {...props} />;
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="section">
      <header className="section-head">
        <h2>{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

export function Figures({ items }: { items: { value: string | number; label: string }[] }) {
  return (
    <dl className="figures">
      {items.map((i) => (
        <div key={i.label}>
          <dt>{i.label}</dt>
          <dd>{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Choose one of a few. Real radio buttons, so arrow keys and screen readers behave. */
export function Choice<T extends string>({ name, label, value, options, onChange }: {
  name: string;
  label: string;
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="choice">
      <legend className="visually-hidden">{label}</legend>
      {options.map((o) => (
        <label key={o.value}>
          <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function HighFive({ activity }: { activity: Activity }) {
  const { me, highFive } = useMe();
  const count = activity.highFives.length;
  const mine = activity.highFives.includes(me.id);
  if (activity.participantIds.includes(me.id)) {
    if (count === 0) return null;
    return (
      <span className="high-five" data-own aria-label={`${count} high ${count === 1 ? "five" : "fives"}`}>
        <Hand size={20} aria-hidden="true" />
        <b>{count}</b>
      </span>
    );
  }
  return (
    <button
      type="button"
      className="high-five"
      aria-pressed={mine}
      aria-label={`High five${count ? `, ${count} so far` : ""}`}
      onClick={() => highFive(activity.id, !mine)}
    >
      <Hand size={20} aria-hidden="true" />
      {count > 0 && <b>{count}</b>}
    </button>
  );
}

/** One recorded session, wherever it is listed. */
export function SessionRow({ activity, showDay = false, showPeople = true }: { activity: Activity; showDay?: boolean; showPeople?: boolean }) {
  const { participants, person, today } = useMe();
  const people = participants.filter((p) => activity.participantIds.includes(p.id));
  const facts = [
    showDay ? relativeDay(activity.date, today) : null,
    activity.effort ? EFFORT_LABEL[activity.effort] : null,
  ].filter(Boolean);
  const first = person(activity.participantIds[0] ?? "");
  return (
    <li className="session" data-family={activity.mode === "family" || undefined}>
      <button type="button" className="session-main" onClick={() => openSheet({ name: "session", id: activity.id })}>
        <span className="session-icon">
          <ActivityIcon type={activity.type} />
        </span>
        <span className="session-text">
          {showPeople && (
            <span className="session-who">
              {people.length === 1 && first ? <Avatar person={first} size={22} /> : <AvatarStack people={people} size={22} />}
              <span>{nameList(people.map((p) => p.name), participants.length)}</span>
            </span>
          )}
          <span className="session-what">
            {ACTIVITY_LABEL[activity.type]} <b>{duration(activity.minutes)}</b>
          </span>
          {(facts.length > 0 || activity.mode === "family") && (
            <span className="session-facts">
              {activity.mode === "family" && <em>Family workout</em>}
              {facts.map((f) => (
                <span key={f}>{f}</span>
              ))}
            </span>
          )}
          {activity.note && <span className="session-note">{activity.note}</span>}
        </span>
      </button>
      <HighFive activity={activity} />
    </li>
  );
}

export function BadgeGrid({ all, earned }: { all: AchievementInfo[]; earned: Earned[] }) {
  return (
    <ul className="badges">
      {all.map((a) => {
        const has = earned.some((e) => e.key === a.key);
        return (
          <li key={a.key} data-earned={has || undefined}>
            <Badge id={a.key} earned={has} />
            <b>{a.title}</b>
            <span>{a.how}</span>
            <span className="visually-hidden">{has ? "Earned" : "Still to come"}</span>
          </li>
        );
      })}
    </ul>
  );
}

const LATEST = 3;

/** The latest achievements, each shown once with everyone who has it. */
export function LatestBadges({ earned }: { earned: Earned[] }) {
  const { person, participants } = useMe();
  const holders = new Map<Earned["key"], string[]>();
  for (const { key, participantId } of earned) {
    const names = holders.get(key) ?? [];
    const name = participantId ? person(participantId)?.name : undefined;
    holders.set(key, name ? [...names, name] : names);
  }
  return (
    <ul className="latest">
      {[...holders].slice(0, LATEST).map(([key, names]) => (
        <li key={key}>
          <Badge id={key} earned size={64} />
          <b>{ACHIEVEMENT_INFO[key].title}</b>
          <span>{names.length === 0 ? "The whole family" : nameList(names, participants.length)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Pick people: one, or several. */
export function PeoplePicker({ people, chosen, several, onToggle, label }: {
  people: Participant[];
  chosen: string[];
  several: boolean;
  onToggle: (id: string) => void;
  label: string;
}) {
  return (
    <fieldset className="people">
      <legend className="visually-hidden">{label}</legend>
      {people.map((p) => (
        <label key={p.id}>
          <input
            type={several ? "checkbox" : "radio"}
            name="people"
            checked={chosen.includes(p.id)}
            onChange={() => onToggle(p.id)}
          />
          <Avatar person={p} size={46} done={chosen.includes(p.id)} />
          <span>{p.name}</span>
        </label>
      ))}
    </fieldset>
  );
}
