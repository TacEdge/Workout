import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Hand, Users } from "lucide-react";
import { ACHIEVEMENT_INFO, type AchievementInfo, type Earned } from "../../shared/achievements";
import { relativeDay } from "../../shared/dates";
import { ACTIVITY_LABEL, EFFORT_LABEL, type Activity, type Participant } from "../../shared/model";
import { duration, nameList } from "../../shared/stats";
import { useMe } from "../data/family";
import { openSheet } from "../lib/router";
import { ActivityIcon } from "./ActivityIcon";
import { Avatar, AvatarStack } from "./Avatar";
import { Badge } from "./Badge";
import { Leaves } from "./Leaves";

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

export function Figures({ items, note }: { items: { value: string | number; label: string }[]; note?: string }) {
  return (
    <div className="figures-card">
      <dl className="figures" data-count={items.length}>
        {items.map((i) => (
          <div key={i.label}>
            <dt>{i.label}</dt>
            <dd>{i.value}</dd>
          </div>
        ))}
      </dl>
      {note && <p className="figures-note">{note}</p>}
    </div>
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

/**
 * A high five, said in words. The button is for someone else's activity; your own shows who cheered.
 * Whoever has given one is pictured beside it, so yours is seen to land.
 */
export function HighFive({ activity }: { activity: Activity }) {
  const { me, participants, highFive } = useMe();
  const [burst, setBurst] = useState(0);
  const givers = participants.filter((p) => activity.highFives.includes(p.id));
  const mine = activity.highFives.includes(me.id);
  const own = activity.participantIds.includes(me.id);
  if (own && givers.length === 0) return null;
  const from = nameList(givers.map((p) => (p.id === me.id ? "you" : p.name)), Infinity);
  return (
    <div className="fives">
      {!own && (
        <button
          type="button"
          className="high-five"
          aria-pressed={mine}
          onClick={() => {
            if (!mine) setBurst((n) => n + 1);
            void highFive(activity.id, !mine);
          }}
        >
          <span className="pill">
            {mine && burst > 0 && <Leaves key={burst} count={10} small />}
            <Hand size={18} aria-hidden="true" />
            High five
          </span>
        </button>
      )}
      {givers.length > 0 && (
        <span className="fives-from">
          {own && <Hand size={18} aria-hidden="true" />}
          <AvatarStack people={givers} size={24} />
          <span className="visually-hidden">
            High {givers.length === 1 ? "five" : "fives"} from {from}
          </span>
          {own && <span aria-hidden="true">{givers.length === 1 ? "1 high five" : `${givers.length} high fives`}</span>}
        </span>
      )}
    </div>
  );
}

/** One recorded session, wherever it is listed: who, what and how long, each in its own place. */
export function SessionRow({ activity, showDay = false, showPeople = true }: { activity: Activity; showDay?: boolean; showPeople?: boolean }) {
  const { participants, person, today } = useMe();
  const people = participants.filter((p) => activity.participantIds.includes(p.id));
  const facts = [
    activity.effort ? EFFORT_LABEL[activity.effort] : null,
    showDay ? relativeDay(activity.date, today) : null,
  ].filter(Boolean);
  const first = person(activity.participantIds[0] ?? "");
  const together = activity.mode === "family";
  return (
    <li className="session" data-family={together || undefined}>
      <button type="button" className="session-main" onClick={() => openSheet({ name: "session", id: activity.id })}>
        <span className="session-icon">
          <ActivityIcon type={activity.type} />
        </span>
        <span className="session-text">
          {showPeople && (
            <span className="session-who">
              {people.length === 1 && first ? <Avatar person={first} size={24} /> : <AvatarStack people={people} size={24} />}
              <b>{nameList(people.map((p) => p.name), participants.length)}</b>
            </span>
          )}
          <span className="session-what">
            <span>{ACTIVITY_LABEL[activity.type]}</span> <b>{duration(activity.minutes)}</b>
          </span>
          {activity.note && <span className="session-note">{activity.note}</span>}
          {(facts.length > 0 || together) && (
            <span className="session-facts">
              {together && <em>Together</em>}
              {facts.map((f) => (
                <span key={f}>{f}</span>
              ))}
            </span>
          )}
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

/** Choose a person by face and by name: the feed's filter, and whose progress is showing. */
export function PersonTabs({ name, label, people, value, onChange, all = false }: {
  name: string;
  label: string;
  people: Participant[];
  value: string | null;
  onChange: (id: string | null) => void;
  /** Offers "All" first. */
  all?: boolean;
}) {
  return (
    <fieldset className="person-tabs" data-all={all || undefined}>
      <legend className="visually-hidden">{label}</legend>
      {all && (
        <label>
          <input type="radio" name={name} checked={value === null} onChange={() => onChange(null)} />
          <i aria-hidden="true">
            <Users size={22} />
          </i>
          <span>All</span>
        </label>
      )}
      {people.map((p) => (
        <label key={p.id}>
          <input type="radio" name={name} checked={value === p.id} onChange={() => onChange(p.id)} />
          <Avatar person={p} size={40} />
          <span>{p.name}</span>
        </label>
      ))}
    </fieldset>
  );
}
