import { useEffect } from "react";
import { shortDay } from "../../shared/dates";
import { nameList } from "../../shared/stats";
import { describe, useMe } from "../data/family";
import { closeSheet } from "../lib/router";
import { Button } from "../ui/parts";
import { Sheet } from "../ui/Sheet";

/** Workouts on this phone that are not in the family's record yet. */
export function WaitingSheet() {
  const { waiting, participants, resend, discard, online } = useMe();
  useEffect(() => {
    if (waiting.length === 0) closeSheet();
  }, [waiting.length]);
  return (
    <Sheet title="Not saved yet">
      <p className="aside">{online ? "Sending from this phone." : "Kept on this phone. These send by themselves when you are back online."}</p>
      <ul className="waiting-list">
        {waiting.map((w) => (
          <li key={w.clientKey}>
            <b>{describe(w.input)}</b>
            <span>
              {shortDay(w.input.date)},{" "}
              {nameList(
                participants.filter((p) => w.input.participantIds.includes(p.id)).map((p) => p.name),
                participants.length,
              ).replace(/^The/, "the")}
            </span>
            {w.problem && <p className="form-problem">{w.problem}</p>}
            <div className="button-pair">
              <Button kind="outline" onClick={() => discard(w.clientKey)}>
                Discard
              </Button>
              {w.problem && (
                <Button kind="outline" onClick={() => resend(w.clientKey)}>
                  Try again
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
