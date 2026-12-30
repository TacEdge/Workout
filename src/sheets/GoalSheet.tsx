import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { goalLimits, type GoalType } from "../../shared/model";
import { duration, goalAmount } from "../../shared/stats";
import { useMe } from "../data/family";
import { closeSheet } from "../lib/router";
import { Button, Choice } from "../ui/parts";
import { Sheet } from "../ui/Sheet";
import { toast } from "../ui/toast";

const STEP: Record<GoalType, number> = { days: 1, workouts: 1, minutes: 30 };
const START: Record<GoalType, number> = { days: 7, workouts: 10, minutes: 300 };

/** A goal that suits you, or none. */
export function GoalSheet() {
  const { me, progress, setGoal } = useMe();
  const [type, setType] = useState<GoalType>(me.goal?.type ?? "days");
  const [targets, setTargets] = useState<Record<GoalType, number>>(() => {
    const start = { ...START, days: Math.min(START.days, progress.days.length) };
    return me.goal ? { ...start, [me.goal.type]: me.goal.target } : start;
  });
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const target = targets[type];
  const { min, max } = goalLimits(type, progress.days.length);
  const step = (by: number): void =>
    setTargets((t) => ({ ...t, [type]: Math.min(max, Math.max(type === "minutes" ? 30 : min, target + by * STEP[type])) }));

  const save = async (goal: { type: GoalType; target: number } | null): Promise<void> => {
    setSaving(true);
    setProblem(null);
    const result = await setGoal(goal);
    setSaving(false);
    if (result.state === "saved") {
      if (goal) toast("saved", "Goal set", goalAmount(goal, goal.target));
      else toast("plain", "Goal removed");
      closeSheet();
    } else setProblem(result.state === "refused" ? result.message : "Not saved. There is no connection. Try again when you are back online.");
  };

  return (
    <Sheet
      title="My goal"
      foot={
        <>
          {problem && (
            <p className="form-problem" role="alert">
              {problem}
            </p>
          )}
          <Button onClick={() => void save({ type, target })} disabled={saving} aria-busy={saving}>
            {saving ? "Saving" : "Set goal"}
          </Button>
          {me.goal && (
            <Button kind="text" onClick={() => void save(null)} disabled={saving}>
              Remove goal
            </Button>
          )}
        </>
      }
    >
      <Choice<GoalType>
        name="goal"
        label="Kind of goal"
        value={type}
        options={[
          { value: "days", label: "Active days" },
          { value: "workouts", label: "Activities" },
          { value: "minutes", label: "Active time" },
        ]}
        onChange={setType}
      />
      <div className="stepper">
        <button type="button" onClick={() => step(-1)} aria-label="Less">
          <Minus size={28} aria-hidden="true" />
        </button>
        <output aria-live="polite">
          <b>{type === "minutes" ? duration(target) : target}</b>
          <span>{type === "days" ? `of ${progress.days.length} days` : type === "workouts" ? (target === 1 ? "activity" : "activities") : "in all"}</span>
        </output>
        <button type="button" onClick={() => step(1)} aria-label="More">
          <Plus size={28} aria-hidden="true" />
        </button>
      </div>
      <p className="aside">Pick what suits you. You can change it any time.</p>
    </Sheet>
  );
}
