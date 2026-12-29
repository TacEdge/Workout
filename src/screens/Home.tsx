import { useState } from "react";
import { Plus, Smartphone, Target, UserPlus, X } from "lucide-react";
import { longDay } from "../../shared/dates";
import { goalAmount, newestFirst } from "../../shared/stats";
import { duration } from "../../shared/stats";
import { useMe } from "../data/family";
import { askToInstall, useInstall } from "../lib/install";
import { go, openSheet } from "../lib/router";
import { read, write } from "../lib/storage";
import { shareInvite } from "../sheets/ProfileSheet";
import { Avatar } from "../ui/Avatar";
import { Brand } from "../ui/Brand";
import { Button, Figures, LatestBadges, Section, SessionRow } from "../ui/parts";
import { Ridge } from "../ui/Ridge";
import { Keepsake } from "./Keepsake";

export function HeroBar() {
  const { me } = useMe();
  return (
    <header className="hero-bar">
      <Brand />
      <button type="button" className="me" onClick={() => openSheet({ name: "profile" })} aria-label={`${me.name}. Switch profile and settings`}>
        <Avatar person={me} size={44} />
      </button>
    </header>
  );
}

const useInstallCard = (): { show: boolean; act: () => void; dismiss: () => void } => {
  const way = useInstall();
  const [gone, setGone] = useState(() => read<boolean>("workout.install-dismissed") === true);
  return {
    show: !gone && way !== "installed",
    act: () => (way === "prompt" ? void askToInstall() : openSheet({ name: "install" })),
    dismiss: () => {
      write("workout.install-dismissed", true);
      setGone(true);
    },
  };
};

function Before() {
  const { me, challenge, participants, progress, stats, today } = useMe();
  const install = useInstallCard();
  const ready = participants.filter((p) => p.joined);
  return (
    <>
      <section className="hero">
        <HeroBar />
        <p className="hero-hello">Kia ora, {me.name}</p>
        <h1 className="hero-count">
          <b>{progress.daysToStart}</b>
          <span>
            {progress.daysToStart === 1 ? "day" : "days"} <br />
            to go
          </span>
        </h1>
        <p className="hero-line">
          We start on {longDay(challenge.startDate)}.
        </p>
        <Ridge days={progress.days} stats={stats} people={participants.length} today={today} />
      </section>
      <div className="page">
        <Section title={ready.length === participants.length ? "Everyone is ready" : `${ready.length} of ${participants.length} ready`}>
          <ul className="today card">
            {participants.map((p) => (
              <li key={p.id}>
                <span className="today-person">
                  <Avatar person={p} size={46} done={p.joined} />
                  <span>{p.name}</span>
                  <span className="visually-hidden">{p.joined ? "Ready" : "Not here yet"}</span>
                </span>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Get ready">
          <ul className="menu card">
            <li>
              <button type="button" onClick={() => openSheet({ name: "goal" })}>
                <Target size={22} aria-hidden="true" />
                <span>{me.goal ? "Your goal" : "Set a goal, if you like"}</span>
                {me.goal && <small>{goalAmount(me.goal, me.goal.target)}</small>}
              </button>
            </li>
            {install.show && (
              <li>
                <button type="button" onClick={install.act}>
                  <Smartphone size={22} aria-hidden="true" />
                  <span>Add to home screen</span>
                </button>
              </li>
            )}
            <li>
              <button type="button" onClick={() => void shareInvite(challenge.name)}>
                <UserPlus size={22} aria-hidden="true" />
                <span>Share the family link</span>
              </button>
            </li>
          </ul>
        </Section>
      </div>
    </>
  );
}

function Active() {
  const { me, participants, activities, progress, stats, today, earned } = useMe();
  const install = useInstallCard();
  const active = stats.activeByDay.get(today) ?? new Set<string>();
  const recent = newestFirst(activities).slice(0, 3);
  return (
    <>
      <section className="hero">
        <HeroBar />
        <p className="hero-hello">Kia ora, {me.name}</p>
        <div className="hero-day">
          <h1>
            Day {progress.dayNumber} <small>of {progress.days.length}</small>
          </h1>
          <p>{progress.daysLeft === 0 ? "Last day" : `${progress.daysLeft} ${progress.daysLeft === 1 ? "day" : "days"} to go`}</p>
        </div>
        <Ridge days={progress.days} stats={stats} people={participants.length} today={today} />
        <Button className="hero-act" onClick={() => openSheet({ name: "log" })}>
          <Plus size={24} strokeWidth={2.6} aria-hidden="true" /> Log workout
        </Button>
      </section>
      <div className="page">
        <Section title={active.size === participants.length ? "Everyone is active today" : active.size === 0 ? "Today" : `${active.size} of ${participants.length} active today`}>
          <ul className="today card">
            {participants.map((p) => (
              <li key={p.id}>
                <button type="button" className="today-person" onClick={() => openSheet({ name: "day", personId: p.id, day: today })}>
                  <Avatar person={p} size={46} done={active.has(p.id)} />
                  <span>{p.name}</span>
                  {active.has(p.id) && <span className="visually-hidden">Active today</span>}
                </button>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Together so far">
          <Figures
            items={[
              { value: stats.workouts, label: stats.workouts === 1 ? "Workout" : "Workouts" },
              { value: duration(stats.minutes), label: "Active time" },
              { value: stats.familySessions, label: stats.familySessions === 1 ? "Family workout" : "Family workouts" },
            ]}
          />
        </Section>

        {earned.length > 0 && (
          <Section title="Latest achievements">
            <LatestBadges earned={earned} />
          </Section>
        )}

        {recent.length > 0 && (
          <Section
            title="Recent activity"
            aside={
              <button type="button" className="more" onClick={() => go("/activity")}>
                See all
              </button>
            }
          >
            <ul className="sessions card">
              {recent.map((a) => (
                <SessionRow key={a.id} activity={a} showDay />
              ))}
            </ul>
          </Section>
        )}

        {install.show && (
          <div className="offer card">
            <button type="button" className="offer-act" onClick={install.act}>
              <Smartphone size={24} aria-hidden="true" />
              <span>Add to home screen</span>
            </button>
            <button type="button" className="icon-button" onClick={install.dismiss} aria-label="Not now">
              <X size={20} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </>
  );
}

export function Home() {
  const { progress } = useMe();
  if (progress.phase === "before") return <Before />;
  if (progress.phase === "complete") return <Keepsake />;
  return <Active />;
}

