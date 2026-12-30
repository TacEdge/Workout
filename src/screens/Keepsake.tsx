import { useState } from "react";
import { Share2 } from "lucide-react";
import { ACHIEVEMENT_INFO, FAMILY } from "../../shared/achievements";
import { rangeLabel } from "../../shared/dates";
import { ACTIVITY_LABEL } from "../../shared/model";
import { duration, goalAmount } from "../../shared/stats";
import { SHARED_COUNTING, activities, activityLabel, sharedLabel } from "../../shared/words";
import { useMe } from "../data/family";
import { giveFile } from "../lib/platform";
import { go } from "../lib/router";
import { ActivityIcon } from "../ui/ActivityIcon";
import { Avatar } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Matrix } from "../ui/Matrix";
import { BadgeGrid, Button, Figures, Section } from "../ui/parts";
import { Ridge } from "../ui/Ridge";
import { toast } from "../ui/toast";
import { SpreadsheetButton } from "./Family";
import { HeroBar } from "./Home";

/** What the family did, to keep. Home becomes this the day after the finish, and stays. */
export function Keepsake() {
  const { challenge, participants, stats, progress, today, earned } = useMe();
  const [drawing, setDrawing] = useState(false);
  const goals = participants.filter((p) => p.goal && earned.some((e) => e.key === "goal-crusher" && e.participantId === p.id));
  const most = stats.typesByWorkouts[0]?.workouts ?? 1;

  const share = async (): Promise<void> => {
    setDrawing(true);
    try {
      const { drawPoster } = await import("../lib/poster");
      const file = await drawPoster({ challenge, participants, stats, earned, days: progress.days });
      if ((await giveFile(file, challenge.name)) === "downloaded") toast("plain", "Picture saved", file.name);
    } catch {
      toast("problem", "The picture could not be made", "Please try again.");
    } finally {
      setDrawing(false);
    }
  };

  return (
    <>
      <section className="hero hero-finish">
        <HeroBar />
        <p className="hero-hello">{rangeLabel(challenge.startDate, challenge.endDate)}</p>
        <h1>We did it, together</h1>
        <Ridge days={progress.days} stats={stats} people={participants.length} today={today} explained={stats.workouts > 0} />
        <Button className="hero-act" onClick={() => void share()} disabled={drawing} aria-busy={drawing}>
          <Share2 size={22} aria-hidden="true" /> {drawing ? "Making the picture" : "Save our picture"}
        </Button>
      </section>
      <div className="page">
        <Figures
          items={[
            { value: stats.workouts, label: activityLabel(stats.workouts) },
            { value: duration(stats.minutes), label: "Active time" },
            { value: stats.familySessions, label: sharedLabel(stats.familySessions) },
          ]}
          note={SHARED_COUNTING}
        />

        <Section title="What each of us did">
          <ul className="shares card">
            {participants.map((p) => {
              const person = stats.people.get(p.id);
              const badges = earned.filter((e) => e.participantId === p.id);
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => go("/progress", p.id)}>
                    <Avatar person={p} size={52} />
                    <span className="shares-text">
                      <b>{p.name}</b>
                      <span>
                        {activities(person?.workouts ?? 0)}, {duration(person?.minutes ?? 0)}
                      </span>
                      {badges.length > 0 && (
                        <span className="shares-badges">
                          {badges.map((e) => (
                            <span key={e.key} title={ACHIEVEMENT_INFO[e.key].title}>
                              <Badge id={e.key} earned size={30} />
                              <span className="visually-hidden">{ACHIEVEMENT_INFO[e.key].title}</span>
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Section>

        {goals.length > 0 && (
          <Section title={goals.length === 1 ? "Personal goal reached" : "Personal goals reached"}>
            <ul className="goals-met card">
              {goals.map((p) => (
                <li key={p.id}>
                  <Avatar person={p} size={36} done />
                  <b>{p.name}</b>
                  <span>{p.goal && goalAmount(p.goal, p.goal.target)}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {stats.typesByWorkouts.length > 0 && (
          <Section title="What we enjoyed most">
            <ul className="favourites card">
              {stats.typesByWorkouts.slice(0, 5).map((t) => (
                <li key={t.type}>
                  <ActivityIcon type={t.type} />
                  <span>{ACTIVITY_LABEL[t.type]}</span>
                  <b>{t.workouts}</b>
                  <i style={{ width: `${(t.workouts / most) * 100}%` }} />
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title="Every day, together">
          <Matrix />
        </Section>
        <Section title="Family achievements">
          <BadgeGrid all={FAMILY} earned={earned.filter((e) => e.participantId === null)} />
        </Section>
        <SpreadsheetButton />
      </div>
    </>
  );
}
