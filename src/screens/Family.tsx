import { FileSpreadsheet } from "lucide-react";
import { FAMILY, MILESTONES } from "../../shared/achievements";
import { activityCsv } from "../../shared/csv";
import type { Snapshot } from "../../shared/model";
import { duration } from "../../shared/stats";
import { useMe } from "../data/family";
import { giveFile } from "../lib/platform";
import { Matrix } from "../ui/Matrix";
import { PageHead } from "../ui/PageHead";
import { BadgeGrid, Button, Figures, Section } from "../ui/parts";
import { toast } from "../ui/toast";

/** How far the family has come towards its milestones. */
export function Milestones({ workouts }: { workouts: number }) {
  const last = MILESTONES[MILESTONES.length - 1] ?? 1;
  const next = MILESTONES.find((m) => workouts < m);
  return (
    <div className="milestones card">
      <p>{next ? `${next - workouts} more ${next - workouts === 1 ? "workout" : "workouts"} to ${next}` : `${last} workouts reached`}</p>
      <div
        className="milestone-track"
        role="progressbar"
        aria-label="Family workouts"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={Math.min(workouts, last)}
        aria-valuetext={`${workouts} workouts`}
      >
        <span style={{ width: `${Math.min(100, (workouts / last) * 100)}%` }} />
        {MILESTONES.map((m) => (
          <i key={m} data-reached={workouts >= m || undefined} style={{ left: `${(m / last) * 100}%` }}>
            {m}
          </i>
        ))}
      </div>
    </div>
  );
}

export function SpreadsheetButton() {
  const family = useMe();
  const save = async (): Promise<void> => {
    const snapshot: Snapshot = { challenge: family.challenge, meId: family.me.id, participants: family.participants, activities: family.activities };
    const file = new File([activityCsv(snapshot)], `family-workouts-${family.challenge.startDate.slice(0, 4)}.csv`, { type: "text/csv" });
    if ((await giveFile(file, "Family workouts")) === "downloaded") toast("plain", "Spreadsheet downloaded", file.name);
  };
  return (
    <Button kind="outline" onClick={() => void save()}>
      <FileSpreadsheet size={20} aria-hidden="true" /> Save as a spreadsheet
    </Button>
  );
}

export function Family() {
  const { stats, earned, activities } = useMe();
  return (
    <>
      <PageHead title="Our family" />
      <div className="page">
        <Figures
          items={[
            { value: stats.workouts, label: stats.workouts === 1 ? "Workout" : "Workouts" },
            { value: duration(stats.minutes), label: "Active time" },
            { value: stats.familySessions, label: stats.familySessions === 1 ? "Family workout" : "Family workouts" },
          ]}
        />
        <Milestones workouts={stats.workouts} />
        <Section title="Every day, together">
          <Matrix />
        </Section>
        <Section title="Family achievements">
          <BadgeGrid all={FAMILY} earned={earned.filter((e) => e.participantId === null)} />
        </Section>
        {activities.length > 0 && <SpreadsheetButton />}
      </div>
    </>
  );
}
