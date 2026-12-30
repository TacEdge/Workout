import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CloudOff, Users } from "lucide-react";
import { relativeDay, shortDay, dayRange, addDays } from "../../shared/dates";
import {
  ACTIVITY_LABEL,
  ACTIVITY_SHORT,
  ACTIVITY_TYPES,
  EFFORTS,
  EFFORT_LABEL,
  MAX_MINUTES,
  MAX_NOTE,
  NOTE_EXAMPLE,
  NOTE_EXAMPLE_ANY,
  QUICK_MINUTES,
  inputProblem,
  tidyNote,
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
  /** The one person of an activity done alone. */
  one: string;
  /** Everyone in an activity done together. */
  many: string[];
  day: string;
  type: ActivityType | null;
  /** A quick choice, or what was typed. */
  minutes: number | null;
  custom: boolean;
  /** Effort is asked for only by those who want it. */
  more: boolean;
  effort: Effort | null;
  /** What they did, in their own words. */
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
  more: Boolean(activity.effort),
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
            note: tidyNote(draft.note),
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

  // Said on the button, so logging for someone else is never a surprise.
  const forOther = draft.mode === "individual" && draft.one !== me.id ? person(draft.one)?.name : undefined;
  const everyone = draft.mode === "family" && draft.many.length === participants.length;
  const saveSays = edit
    ? "Save changes"
    : same
      ? "Save anyway"
      : draft.mode === "family"
        ? everyone
          ? "Save for everyone"
          : `Save for ${draft.many.length} people`
        : forOther
          ? `Save for ${forOther}`
          : "Save activity";

  const parts = { who: useRef<HTMLDivElement>(null), type: useRef<HTMLDivElement>(null), minutes: useRef<HTMLDivElement>(null) };

  // One line until there is more to say, then as tall as what has been written.
  const words = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const box = words.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight + box.offsetHeight - box.clientHeight}px`;
    // With the keyboard up there is little room, and dictated words arrive all at once: keep the box clear of Save.
    if (document.activeElement === box) box.scrollIntoView({ block: "nearest" });
  }, [draft.note, draft.type]);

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
      title={edit ? "Edit activity" : "Log activity"}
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
              <b>Already logged?</b> {same.recordedBy === me.id ? "You" : (person(same.recordedBy)?.name ?? "Someone")} logged {describe(same)}
              {same.participantIds.length === 1 && same.participantIds[0] === same.recordedBy
                ? ""
                : ` for ${nameList(
                    participants.filter((p) => same.participantIds.includes(p.id)).map((p) => p.name),
                    participants.length,
                  ).replace(/^The/, "the")}`}{" "}
              that day.
            </p>
          )}
          <Button type="submit" form={form} data-incomplete={missing ? true : undefined} aria-busy={saving} disabled={saving}>
            {saving ? "Saving" : missing ? missing.say : saveSays}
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
            label="Who"
            value={draft.mode}
            options={[
              { value: "individual", label: draft.one === me.id ? "Just me" : `Just ${person(draft.one)?.name ?? "one"}` },
              { value: "family", label: "Together" },
            ]}
            onChange={(mode) =>
              change(
                mode === "family"
                  ? { mode, many: draft.many.length > 1 ? draft.many : [draft.one] }
                  : { mode, one: draft.many.includes(me.id) ? me.id : (draft.many[0] ?? me.id) },
              )
            }
          />
          {draft.mode === "family" && (
            <div className="who-head">
              <h3>Who joined in?</h3>
              <button
                type="button"
                className="everyone"
                aria-pressed={everyone}
                onClick={() => change({ many: everyone ? [me.id] : participants.map((p) => p.id) })}
              >
                <span className="pill">
                  <Users size={18} aria-hidden="true" /> Everyone
                </span>
              </button>
            </div>
          )}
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
                <ActivityIcon type={t} size={26} />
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
              <input type="radio" name="minutes" checked={draft.custom} onChange={() => change({ custom: true, minutes: null })} aria-label="Other length" />
              <span>Other</span>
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

        <label className="log-part note">
          <h3>
            What did you do?
            <span>{draft.note.length >= MAX_NOTE - 40 ? `${MAX_NOTE - draft.note.length} left` : "Optional"}</span>
          </h3>
          <textarea
            ref={words}
            rows={1}
            maxLength={MAX_NOTE}
            placeholder={draft.type ? NOTE_EXAMPLE[draft.type] : NOTE_EXAMPLE_ANY}
            value={draft.note}
            onChange={(event) => change({ note: event.target.value })}
          />
        </label>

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
            <h3>
              Effort <span>Optional</span>
            </h3>
            <Choice<Effort | "none">
              name="effort"
              label="Effort"
              value={draft.effort ?? "none"}
              options={[{ value: "none", label: "Not set" }, ...EFFORTS.map((e) => ({ value: e, label: EFFORT_LABEL[e] }))]}
              onChange={(e) => change({ effort: e === "none" ? null : e })}
            />
          </div>
        ) : (
          <Button kind="text" className="log-more" onClick={() => change({ more: true })}>
            Add effort
          </Button>
        )}
      </form>
    </Sheet>
  );
}
