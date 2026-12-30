import { useEffect } from "react";
import { nameList } from "../../shared/stats";
import { describe, useMe } from "../data/family";
import { KEYS, read, write } from "../lib/storage";
import { toast } from "./toast";

type Seen = Record<string, string[]>;

/**
 * Tells you when someone gives your activity a high five: at once if the app is open, otherwise the
 * next time it is. Each phone remembers what each person has been told, so it is said once, and a
 * phone new to the challenge does not replay the past.
 */
export function HighFiveNews() {
  const { activities, me, person, live, challenge } = useMe();
  const owner = `${challenge.id}:${me.id}`;
  useEffect(() => {
    if (!live) return;
    const mine = activities.filter((a) => a.participantIds.includes(me.id));
    const now = mine.flatMap((a) => a.highFives.filter((id) => id !== me.id).map((id) => `${a.id}|${id}`));
    const all = read<Seen>(KEYS.fives) ?? {};
    const before = all[owner];
    const fresh = before ? now.filter((key) => !before.includes(key)) : [];
    if (!before || fresh.length > 0 || before.length !== now.length) write(KEYS.fives, { ...all, [owner]: now });
    if (fresh.length === 0) return;
    const names = [...new Set(fresh.map((key) => person(key.split("|")[1] ?? "")?.name).filter((name): name is string => Boolean(name)))];
    const about = new Set(fresh.map((key) => key.split("|")[0]));
    const [only] = mine.filter((a) => about.has(a.id));
    toast("five", `High five from ${nameList(names, Infinity)}`, about.size === 1 && only ? describe(only) : `For ${about.size} of your activities`);
  }, [activities, me.id, owner, live, person]);
  return null;
}
