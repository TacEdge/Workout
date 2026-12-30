import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ACHIEVEMENT_INFO, type Earned } from "../../shared/achievements";
import { useMe } from "../data/family";
import { useView } from "../lib/router";
import { KEYS, read, write } from "../lib/storage";
import { Badge } from "./Badge";
import { Leaves } from "./Leaves";
import { Button } from "./parts";

type Seen = Record<string, string[]>;

/**
 * A moment for each achievement: your own, and the family's. Each phone remembers what each person
 * has seen, so it is celebrated once; a phone new to the challenge does not replay the past.
 */
export function Celebrations() {
  const { earned, me, live, challenge } = useMe();
  const { sheet } = useView();
  const [showing, setShowing] = useState<Earned[]>([]);

  const owner = `${challenge.id}:${me.id}`;
  useEffect(() => {
    if (!live || sheet || showing.length > 0) return;
    const mine = earned.filter((e) => e.participantId === me.id || e.participantId === null);
    const seen = read<Seen>(KEYS.seen) ?? {};
    const before = seen[owner];
    const fresh = before ? mine.filter((e) => !before.includes(e.key)) : [];
    // Written from what is earned now, so one lost to a deletion can be celebrated again.
    const keep = (): void => {
      write(KEYS.seen, { ...seen, [owner]: mine.map((e) => e.key) });
    };
    if (fresh.length === 0) {
      if (before?.length !== mine.length) keep();
      return;
    }
    // "Saved" is said first; then the celebration.
    const timer = setTimeout(() => {
      keep();
      setShowing(fresh.reverse());
    }, 1100);
    return () => clearTimeout(timer);
  }, [earned, me.id, owner, live, sheet, showing.length]);

  if (showing.length === 0) return null;
  return <Celebration key={owner} earned={showing} onDone={() => setShowing([])} />;
}

function Celebration({ earned, onDone }: { earned: Earned[]; onDone: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    // The title is read out first; "Nice" is the next stop, and Enter or Escape closes it from anywhere.
    title.current?.focus();
    return () => dialog?.close();
  }, []);
  const [first] = earned;
  if (!first) return null;
  return (
    <dialog
      ref={ref}
      className="celebration"
      aria-labelledby="celebration-title"
      onCancel={(event) => {
        event.preventDefault();
        onDone();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === title.current) onDone();
      }}
    >
      <div className="celebration-badges" data-count={earned.length}>
        <Leaves />
        {earned.map((e, i) => (
          <span key={e.key} style={{ animationDelay: `${i * 140}ms` }}>
            <Badge id={e.key} earned size={earned.length === 1 ? 176 : 112} />
          </span>
        ))}
      </div>
      <p>{earned.every((e) => e.participantId === null) ? "The whole family" : "Well done"}</p>
      <h2 id="celebration-title" ref={title} tabIndex={-1}>
        {earned.map((e) => (
          <span key={e.key}>{ACHIEVEMENT_INFO[e.key].title}</span>
        ))}
      </h2>
      {earned.length === 1 && <p className="celebration-how">{ACHIEVEMENT_INFO[first.key].how}</p>}
      <Button onClick={onDone}>Nice</Button>
    </dialog>
  );
}
