import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CloudOff } from "lucide-react";
import { relativeDay, shortDay, dayRange, addDays } from "../../shared/dates";
import {
  ACTIVITY_LABEL,
  ACTIVITY_SHORT,
  ACTIVITY_TYPES,
  EFFORTS,
  EFFORT_LABEL,
  MAX_MINUTES,
  MAX_NOTE,
  QUICK_MINUTES,
  inputProblem,
  type Activity,
  type ActivityInput,
  type ActivityType,
  type Effort,
  type Mode,
} from "../../shared/model";
import { duration, likelyDuplicate, nameList } from "../../shared/stats";
import { describe, useMe } from "../data/family";
import { closeSheet } from "../lib/router";
import { KEYS, forget, read, write } from "../lib/storage";
import { ActivityIcon } from "../ui/ActivityIcon";
import { Button, Choice, PeoplePicker } from "../ui/parts";
import { Sheet } from "../ui/Sheet";
import { toast } from "../ui/toast";

interface Draft {
  mode: Mode;
  /** The one person of an individual workout. */
  one: string;
  /** Everyone in a family workout. */
  many: string[];
  day: string;
  type: ActivityType | null;
  /** A quick choice, or what was typed. */
  minutes: number | null;
  custom: boolean;
  more: boolean;
  effort: Effort | null;
  note: string;
}

const draftFrom = (activity: Activity, meId: string): Draft => ({
  mode: activity.mode,
  one: activity.participantIds[0] ?? meId,
  many: activity.mode === "family" ? activity.participantIds : [activity.participantIds[0] ?? meId],
  day: activity.date,
  type: activity.type,
  minutes: activity.minutes,
  custom: !(QUICK_MINUTES as readonly number[]).includes(activity.minutes),
  more: Boolean(activity.effort ?? activity.note),
  effort: activity.effort,
  note: activity.note ?? "",
});

type Missing = "who" | "type" | "minutes";

export function LogSheet({ edit, day }: { edit?: Activity; day?: string }) {
  const { me, participants, person, activities, challenge, today, record, correct } = useMe();
  const lastDay = today > challenge.endDate ? challenge.endDate : today;
  const form = useId();

  const [draft, setDraft] = useState<Draft>(() => {
    if (edit) return draftFrom(edit, me.id);
    const fresh: Draft = {
      mode: "individual",
      one: me.id,
      many: [me.id],
      day: day ?? lastDay,
      type: null,
      minutes: null,
      custom: false,
      more: false,
      effort: null,
      note: "",
    };
    // Left by a refresh or an interruption part-way through; closing the sheet clears it.
    const kept = read<{ meId: string; draft: Draft }>(KEYS.draft);
    return kept && kept.meId === me.id && kept.draft.day <= lastDay ? kept.draft : fresh;
  });
  const [saving, setSaving] = useState(false);
  // Held from the first tap: a second can land before the screen has had time to change.
  const busy = useRef(false);
  const [slow, setSlow] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);

  const change = (next: Partial<Draft>): void => {
    setProblem(null);
    setDraft((d) => ({ ...d, ...next }));
  };

  useEffect(() => {
    if (!edit) write(KEYS.draft, { meId: me.id, draft });
  }, [edit, me.id, draft]);
  // Only a real close clears the draft: a refresh never runs this.
  useEffect(() => () => forget(KEYS.draft), []);

  const input = useMemo(
    (): ActivityInput | null =>
      draft.type && draft.minutes
        ? {
            date: draft.day,
            type: draft.type,
            minutes: draft.minutes,
            mode: draft.mode,
            participantIds: draft.mode === "individual" ? [draft.one] : participants.map((p) => p.id).filter((id) => draft.many.includes(id)),
            effort: draft.effort,
            note: draft.note.trim() || null,
          }
        : null,
    [draft, participants],
  );

  const missing: { what: Missing; say: string } | null =
    draft.mode === "family" && draft.many.length < 2
      ? { what: "who", say: "Choose who joined in" }
      : !draft.type
        ? { what: "type", say: "Choose an activity" }
        : !draft.minutes
          ? { what: "minutes", say: "Choose how long" }
          : null;

  const same = input && !edit && !missing ? likelyDuplicate(input, activities) : null;

  const parts = { who: useRef<HTMLDivElement>(null), type: useRef<HTMLDivElement>(null), minutes: useRef<HTMLDivElement>(null) };

  const save = async (): Promise<void> => {
    if (busy.current) return;
    if (missing || !input) {
      if (missing) {
        const part = parts[missing.what].current;
        part?.scrollIntoView({ block: "center", behavior: "smooth" });
        part?.setAttribute("data-nudge", "");
        setTimeout(() => part?.removeAttribute("data-nudge"), 600);
      }
      return;
    }
    const wrong = inputProblem(input, challenge, today);
    if (wrong) {
      setProblem(wrong);
      return;
    }
    busy.current = true;
    setSaving(true);
    setProblem(null);
    const timer = setTimeout(() => setSlow(true), 4000);
    const result = edit ? await correct(edit.id, input) : await record(input);
    clearTimeout(timer);
    busy.current = false;
    setSaving(false);
    setSlow(false);
    if (result.state === "saved") {
      if (edit) toast("saved", "Changes saved", describe(input));
      closeSheet();
    } else if (result.state === "waiting") setWaiting(true);
    else if (result.state === "refused") setProblem(result.message);
    else setProblem("Not saved. There is no connection, so keep this open and try again when you are back online.");
  };

  if (waiting && input) {
    return (
      <Sheet title="Not saved yet" foot={<Button onClick={closeSheet}>OK</Button>}>
        <div className="waiting-note">
          <CloudOff size={44} aria-hidden="true" />
          <p>
            <b>{describe(input)}</b> is kept on this phone.
          </p>
          <p>It will be sent by itself when you are back online. Until then it is not in the family’s record.</p>
        </div>
      </Sheet>
    );
  }

  const yesterday = addDays(lastDay, -1);
  const earlier = dayRange(challenge.startDate, addDays(lastDay, -2)).reverse();
  const recent = [lastDay, yesterday].filter((d) => d >= challenge.startDate);

  return (
    <Sheet
      title={edit ? "Edit workout" : "Log workout"}
      tall
      foot={
        <>
          {problem && (
            <p className="form-problem" role="alert">
              {problem}
            </p>
          )}
          {!problem && slow && (
            <p className="form-problem" role="status">
              Still trying. This is not saved yet.
            </p>
          )}
          {!problem && !slow && same && (
            <p className="form-notice" role="status">
              <b>Already recorded?</b> {person(same.recordedBy)?.name ?? "Someone"} logged {describe(same).toLowerCase()} for{" "}
              {nameList(
                participants.filter((p) => same.participantIds.includes(p.id)).map((p) => p.name),
                participants.length,
              ).replace(/^The/, "the")}{" "}
              that day.
            </p>
          )}
          <Button type="submit" form={form} data-incomplete={missing ? true : undefined} aria-busy={saving} disabled={saving}>
            {saving ? "Saving" : missing ? missing.say : edit ? "Save changes" : same ? "Save anyway" : "Save workout"}
          </Button>
        </>
      }
    >
      <form
        id={form}
        className="log"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div ref={parts.who} className="log-part">
          <Choice<Mode>
            name="mode"
            label="Kind of workout"
            value={draft.mode}
            options={[
              { value: "individual", label: "Individual" },
              { value: "family", label: "Family" },
            ]}
            onChange={(mode) =>
              change(
                mode === "family"
                  ? { mode, many: draft.many.length > 1 ? draft.many : [draft.one] }
                  : { mode, one: draft.many.includes(me.id) ? me.id : (draft.many[0] ?? me.id) },
              )
            }
          />
          <PeoplePicker
            label={draft.mode === "family" ? "Who joined in" : "Who did it"}
            people={participants}
            several={draft.mode === "family"}
            chosen={draft.mode === "family" ? draft.many : [draft.one]}
            onToggle={(id) =>
              draft.mode === "individual"
                ? change({ one: id })
                : change({ many: draft.many.includes(id) ? draft.many.filter((x) => x !== id) : [...draft.many, id] })
            }
          />
        </div>

        <div ref={parts.type} className="log-part">
          <h3>Activity</h3>
          <fieldset className="types">
            <legend className="visually-hidden">Activity</legend>
            {ACTIVITY_TYPES.map((t) => (
              <label key={t} title={ACTIVITY_LABEL[t]}>
                <input type="radio" name="type" checked={draft.type === t} onChange={() => change({ type: t })} aria-label={ACTIVITY_LABEL[t]} />
                <ActivityIcon type={t} size={28} />
                <span>{ACTIVITY_SHORT[t]}</span>
              </label>
            ))}
          </fieldset>
        </div>

        <div ref={parts.minutes} className="log-part">
          <h3>
            Minutes
            {draft.minutes !== null && draft.minutes >= 60 && <span>{duration(draft.minutes)}</span>}
          </h3>
          <fieldset className="minutes">
            <legend className="visually-hidden">Minutes</legend>
            {QUICK_MINUTES.map((m) => (
              <label key={m}>
                <input
                  type="radio"
                  name="minutes"
                  checked={!draft.custom && draft.minutes === m}
                  onChange={() => change({ minutes: m, custom: false })}
                  aria-label={`${m} minutes`}
                />
                <span>{m}</span>
              </label>
            ))}
            <label className="minutes-custom">
              <input type="radio" name="minutes" checked={draft.custom} onChange={() => change({ custom: true, minutes: null })} />
              <span>Custom</span>
            </label>
          </fieldset>
          {draft.custom && (
            <label className="minutes-typed">
              <span className="visually-hidden">Minutes, up to {MAX_MINUTES}</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={3}
                autoFocus={!edit}
                enterKeyHint="done"
                value={draft.minutes ?? ""}
                onChange={(event) => change({ minutes: Number(event.target.value.replace(/\D/g, "")) || null })}
              />
              <span aria-hidden="true">minutes</span>
            </label>
          )}
        </div>

        <div className="log-part">
          <h3>Day</h3>
          <div className="days">
            {recent.map((d) => (
              <label key={d}>
                <input type="radio" name="day" checked={draft.day === d} onChange={() => change({ day: d })} />
                <span>{relativeDay(d, today)}</span>
              </label>
            ))}
            {earlier.length > 0 && (
              <label className="days-earlier" data-chosen={earlier.includes(draft.day) || undefined}>
                <span className="visually-hidden">Another day</span>
                <select value={earlier.includes(draft.day) ? draft.day : ""} onChange={(event) => change({ day: event.target.value })}>
                  <option value="" disabled>
                    Earlier
                  </option>
                  {earlier.map((d) => (
                    <option key={d} value={d}>
                      {shortDay(d)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>

        {draft.more ? (
          <div className="log-part">
            <h3>Effort</h3>
            <Choice<Effort | "none">
              name="effort"
              label="Effort"
              value={draft.effort ?? "none"}
              options={[{ value: "none", label: "Not set" }, ...EFFORTS.map((e) => ({ value: e, label: EFFORT_LABEL[e] }))]}
              onChange={(e) => change({ effort: e === "none" ? null : e })}
            />
            <label className="note">
              <h3>Note</h3>
              <textarea rows={2} maxLength={MAX_NOTE} value={draft.note} onChange={(event) => change({ note: event.target.value })} />
            </label>
          </div>
        ) : (
          <Button kind="text" className="log-more" onClick={() => change({ more: true })}>
            Add effort or a note
          </Button>
        )}
      </form>
    </Sheet>
  );
}
