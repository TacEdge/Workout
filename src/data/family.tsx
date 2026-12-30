import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useConvex, useConvexConnectionState, useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { earnedAchievements, type Earned } from "../../shared/achievements";
import { dayIn, relativeDay } from "../../shared/dates";
import { ACTIVITY_LABEL, type Activity, type ActivityInput, type AvatarKey, type Challenge, type Goal, type Participant, type Snapshot } from "../../shared/model";
import { challengeProgress, duration, familyStats, type FamilyStats, type Progress } from "../../shared/stats";
import { useNow } from "../lib/clock";
import { randomKey } from "../lib/platform";
import { KEYS, read, write } from "../lib/storage";
import { toast } from "../ui/toast";
import { refusal } from "./errors";
import { outbox, useOutbox, type Waiting } from "./outbox";
import { pictures } from "./pictures";
import { session } from "./session";

/** How long a save may take before the person is told it has not happened yet. */
const PATIENCE_MS = 4000;

export type SaveResult =
  | { state: "saved" }
  /** Not saved. It is on this phone and will be sent by itself. */
  | { state: "waiting" }
  /** Not saved, and not kept anywhere else: the form must stay open. */
  | { state: "unsent" }
  | { state: "refused"; message: string };

interface FamilyData {
  challenge: Challenge;
  participants: Participant[];
  activities: Activity[];
  me: Participant | null;
  person: (id: string) => Participant | undefined;
  stats: FamilyStats;
  progress: Progress;
  earned: Earned[];
  now: number;
  today: string;
  /** False when what is showing was kept on this phone and may be out of date. */
  live: boolean;
  online: boolean;
  waiting: Waiting[];
  record: (input: ActivityInput) => Promise<SaveResult>;
  resend: (clientKey: string) => void;
  /** Gives up a workout still on this phone, even one already on its way. */
  discard: (clientKey: string) => void;
  correct: (id: string, input: ActivityInput) => Promise<SaveResult>;
  remove: (id: string) => Promise<SaveResult>;
  highFive: (id: string, on: boolean) => Promise<void>;
  chooseProfile: (id: string) => Promise<SaveResult>;
  setGoal: (goal: Pick<Goal, "type" | "target"> | null) => Promise<SaveResult>;
  savePicture: (jpeg: ArrayBuffer) => Promise<SaveResult>;
  /** An animal instead of a picture. */
  chooseAnimal: (animal: AvatarKey) => Promise<SaveResult>;
}

const Context = createContext<FamilyData | null>(null);

export const useFamily = (): FamilyData => {
  const family = useContext(Context);
  if (!family) throw new Error("useFamily needs a FamilyProvider");
  return family;
};

/** Everything, once a profile is chosen: the pages inside the app always have a person. */
export const useMe = (): FamilyData & { me: Participant } => {
  const family = useFamily();
  if (!family.me) throw new Error("No profile is chosen");
  return family as FamilyData & { me: Participant };
};

/** True once the connection has been missing long enough to mention. */
const useOffline = (connected: boolean): boolean => {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (connected) {
      setOffline(false);
      return;
    }
    const timer = setTimeout(() => setOffline(true), 3000);
    return () => clearTimeout(timer);
  }, [connected]);
  return offline;
};

export const describe = (input: Pick<ActivityInput, "type" | "minutes">): string =>
  `${ACTIVITY_LABEL[input.type]}, ${duration(input.minutes)}`;

/** What "Saved" says: for whom when it was not just the person holding the phone, and which day when not today. */
export const savedWords = (
  input: ActivityInput,
  recordedBy: string,
  participants: Participant[],
  today: string,
): { title: string; detail: string } => {
  const people = participants.filter((p) => input.participantIds.includes(p.id));
  const [one] = people;
  const title =
    input.mode === "family"
      ? people.length === participants.length
        ? "Saved for everyone"
        : `Saved for ${people.length} people`
      : one && one.id !== recordedBy
        ? `Saved for ${one.name}`
        : "Saved";
  const detail = !today || input.date === today ? describe(input) : `${describe(input)} · ${relativeDay(input.date, today)}`;
  return { title, detail };
};

interface ProviderProps {
  token: string;
  loading: (offline: boolean) => ReactNode;
  children: ReactNode;
}

export function FamilyProvider({ token, loading, children }: ProviderProps) {
  const convex = useConvex();
  const answer = useQuery(api.family.snapshot, { token });
  const connection = useConvexConnectionState();
  const connected = connection.isWebSocketConnected;
  const offline = useOffline(connected);
  const now = useNow();
  const [kept] = useState(() => read<Snapshot>(KEYS.snapshot));
  const items = useOutbox();

  useEffect(() => {
    if (answer === null) session.end("This phone needs the family link again.");
    else if (answer) write(KEYS.snapshot, answer);
  }, [answer]);

  // Pictures travel apart from the snapshot, once each, so the records stay light.
  const wanted = answer?.participants.map((p) => `${p.id} ${p.picture ?? ""}`).join();
  const people = useRef<Participant[]>([]);
  people.current = answer?.participants ?? [];
  useEffect(() => {
    if (!wanted || !connected) return;
    let over = false;
    pictures.only(people.current);
    for (const { id: personId, picture } of people.current) {
      if (!picture || pictures.has(personId, picture)) continue;
      convex.query(api.pictures.get, { token, id: picture as Id<"pictures"> }).then(
        (jpeg) => {
          if (jpeg && !over) pictures.keep(personId, picture, jpeg);
        },
        () => undefined, // their animal shows instead
      );
    }
    return () => {
      over = true;
    };
  }, [wanted, connected, convex, token]);

  const snapshot = answer ?? kept;
  const challengeId = snapshot?.challenge.id;
  const waiting = useMemo(() => items.filter((i) => i.challengeId === challengeId), [items, challengeId]);

  // --- Sending what is waiting -------------------------------------------------------------------
  // Nothing is handed over until there is a connection, so what is given up before then never leaves.
  const inflight = useRef(new Set<string>());
  const givenUp = useRef(new Set<string>());
  const arrivals = useRef(new Map<string, (result: SaveResult) => void>());
  const connectedNow = useRef(connected);
  connectedNow.current = connected;
  const offlineNow = useRef(offline);
  offlineNow.current = offline;
  // What the "Saved" message needs to say who and when, read at the moment an entry arrives.
  const scene = useRef<{ participants: Participant[]; today: string }>({ participants: [], today: "" });

  const send = useCallback(
    async (item: Waiting): Promise<void> => {
      const { clientKey, input } = item;
      if (inflight.current.has(clientKey)) return;
      inflight.current.add(clientKey);
      let result: SaveResult;
      try {
        const id = await convex.mutation(api.activities.add, {
          token,
          clientKey,
          recordedBy: item.recordedBy as Id<"participants">,
          ...input,
          participantIds: input.participantIds as Id<"participants">[],
        });
        if (givenUp.current.has(clientKey)) {
          // Discarded while it was on its way: take it back.
          await convex.mutation(api.activities.remove, { token, id });
        } else {
          outbox.remove(clientKey);
          const said = savedWords(input, item.recordedBy, scene.current.participants, scene.current.today);
          toast("saved", said.title, said.detail);
        }
        result = { state: "saved" };
      } catch (error) {
        const { code, message } = refusal(error);
        if (code !== "signed-out") outbox.flag(clientKey, message);
        result = { state: "refused", message };
      }
      inflight.current.delete(clientKey);
      arrivals.current.get(clientKey)?.(result);
    },
    [convex, token],
  );

  useEffect(() => {
    if (!connected || !answer) return;
    for (const item of waiting) {
      // It may have arrived although the reply was lost.
      if (answer.activities.some((a) => a.clientKey === item.clientKey)) {
        if (!inflight.current.has(item.clientKey)) outbox.remove(item.clientKey);
      } else if (!item.problem) void send(item);
    }
  }, [connected, answer, waiting, send]);

  const record = useCallback(
    async (input: ActivityInput): Promise<SaveResult> => {
      if (!snapshot?.meId) return { state: "refused", message: "Choose who you are first." };
      const item: Waiting = {
        clientKey: randomKey(16),
        recordedBy: snapshot.meId,
        challengeId: snapshot.challenge.id,
        input,
        queuedAt: Date.now(),
        problem: null,
        late: false,
      };
      const patience = offlineNow.current ? 0 : PATIENCE_MS;
      const arrival = new Promise<SaveResult | null>((resolve) => {
        arrivals.current.set(item.clientKey, resolve);
        setTimeout(() => resolve(null), patience);
      });
      // Putting it here is what sends it, by the effect above.
      const keptHere = outbox.put(item);
      const result = await arrival;
      arrivals.current.delete(item.clientKey);
      if (!result) {
        outbox.markLate(item.clientKey);
        return { state: keptHere ? "waiting" : "unsent" };
      }
      // The form is still open and still holds it, so it need not wait here as well.
      if (result.state === "refused") outbox.remove(item.clientKey);
      return result;
    },
    [snapshot],
  );

  const resend = useCallback((clientKey: string) => outbox.flag(clientKey, null), []);
  const discard = useCallback((clientKey: string) => {
    if (inflight.current.has(clientKey)) givenUp.current.add(clientKey);
    outbox.remove(clientKey);
  }, []);

  // --- Changes that need a connection ------------------------------------------------------------
  /** A phone just opened, or just out of a pocket, connects a moment after it shows the records. That is not offline. */
  const reached = useCallback(async (): Promise<boolean> => {
    for (const until = Date.now() + PATIENCE_MS; !connectedNow.current && !offlineNow.current && Date.now() < until; ) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return connectedNow.current;
  }, []);
  const change = useCallback(async (work: () => Promise<unknown>): Promise<SaveResult> => {
    if (!(await reached())) return { state: "unsent" };
    try {
      await work();
      return { state: "saved" };
    } catch (error) {
      return { state: "refused", message: refusal(error).message };
    }
  }, [reached]);

  const correct = useCallback(
    (id: string, input: ActivityInput) =>
      change(() =>
        convex.mutation(api.activities.edit, {
          token,
          id: id as Id<"activities">,
          ...input,
          participantIds: input.participantIds as Id<"participants">[],
        }),
      ),
    [change, convex, token],
  );
  const remove = useCallback(
    (id: string) => change(() => convex.mutation(api.activities.remove, { token, id: id as Id<"activities"> })),
    [change, convex, token],
  );
  const chooseProfile = useCallback(
    (id: string) =>
      change(() => convex.mutation(api.family.chooseProfile, { token, participantId: id as Id<"participants"> })),
    [change, convex, token],
  );
  const setGoal = useCallback(
    (goal: Pick<Goal, "type" | "target"> | null) => change(() => convex.mutation(api.family.setGoal, { token, goal })),
    [change, convex, token],
  );

  const savePicture = useCallback(
    (picture: ArrayBuffer) => change(() => convex.mutation(api.pictures.save, { token, picture })),
    [change, convex, token],
  );
  const chooseAnimal = useCallback(
    (animal: AvatarKey) => change(() => convex.mutation(api.pictures.chooseAnimal, { token, animal })),
    [change, convex, token],
  );

  // A high five shows at once, and goes again if the server does not take it.
  const highFiveMutation = useMutation(api.activities.highFive).withOptimisticUpdate((store, { id, on }) => {
    const before = store.getQuery(api.family.snapshot, { token });
    if (!before?.meId) return;
    const meId = before.meId;
    store.setQuery(api.family.snapshot, { token }, {
      ...before,
      activities: before.activities.map((a) =>
        a.id === id ? { ...a, highFives: [...a.highFives.filter((p) => p !== meId), ...(on ? [meId] : [])] } : a,
      ),
    });
  });
  const highFiveRef = useRef(highFiveMutation);
  highFiveRef.current = highFiveMutation;
  const highFive = useCallback(
    async (id: string, on: boolean): Promise<void> => {
      if (!(await reached())) {
        toast("problem", "No connection", "Try that again when you are back online.");
        return;
      }
      highFiveRef.current({ token, id: id as Id<"activities">, on }).catch((error: unknown) => {
        toast("problem", "That did not send", refusal(error).message);
      });
    },
    [token, reached],
  );

  // --- What the pages read -----------------------------------------------------------------------
  const today = snapshot ? dayIn(snapshot.challenge.timeZone, now) : "";
  scene.current = { participants: snapshot?.participants ?? [], today };
  const value = useMemo((): FamilyData | null => {
    if (!snapshot) return null;
    const { challenge, participants, activities, meId } = snapshot;
    const people = new Map(participants.map((p) => [p.id, p]));
    return {
      challenge,
      participants,
      activities,
      me: (meId && people.get(meId)) || null,
      person: (id) => people.get(id),
      stats: familyStats(participants, activities),
      progress: challengeProgress(challenge, today),
      earned: earnedAchievements(challenge, participants, activities, Date.now(), today),
      now,
      today,
      live: Boolean(answer),
      online: !offline,
      waiting: waiting.filter((i) => i.late || i.problem),
      record,
      resend,
      discard,
      correct,
      remove,
      highFive,
      chooseProfile,
      setGoal,
      savePicture,
      chooseAnimal,
    };
  }, [snapshot, today, now, answer, offline, waiting, record, resend, discard, correct, remove, highFive, chooseProfile, setGoal, savePicture, chooseAnimal]);

  if (!value || answer === null) return <>{loading(offline)}</>;
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
