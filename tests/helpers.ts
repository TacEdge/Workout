import { convexTest } from "convex-test";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import type { Id } from "../convex/_generated/dataModel";
import type { ActivityInput, Snapshot } from "../shared/model";
import { PICTURE_SIDE } from "../shared/picture";

export const modules = import.meta.glob("../convex/**/*.*s");

/** Invented people: the real family's names never appear in this repository. */
export const PEOPLE = ["Aroha", "Ben", "Nana Jo", "Tess", "Max", "Poppy"];
export const CODE = "7K4M-Q2XP-9HTR";
export const CHALLENGE = {
  slug: "summer-test",
  name: "Family Fitness Challenge",
  startDate: "2027-01-02",
  endDate: "2027-01-14",
  timeZone: "Pacific/Auckland",
  participants: PEOPLE,
  code: CODE,
};

export const setUp = async () => {
  const t = convexTest(schema, modules);
  await t.mutation(internal.setup.configure, CHALLENGE);
  return t;
};
export type Backend = Awaited<ReturnType<typeof setUp>>;

/** The shape of a JPEG, as far as the server reads one. With extras: a place, a note, a thumbnail and something on the end. */
export const jpeg = ({ width = PICTURE_SIDE, scan = 300, extras = false } = {}): Uint8Array<ArrayBuffer> => {
  const words = (text: string): number[] => [...text].map((c) => c.charCodeAt(0));
  const part = (marker: number, body: number[]): number[] => [0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
  const size = [8, PICTURE_SIDE >> 8, PICTURE_SIDE & 255, width >> 8, width & 255, 1, 1, 0x11, 0];
  // Inside the picture itself 0xff is followed by 0, or marks a place to start again.
  const inside = [1, 2, 0xff, 0, 3, 0xff, 0xd3, 4, ...Array<number>(scan).fill(7)];
  return new Uint8Array([
    0xff, 0xd8,
    ...(extras ? [...part(0xe0, words("JFIF")), ...part(0xe1, words("Exif at home")), ...part(0xfe, words("Secret note"))] : []),
    ...part(0xdb, [0, ...Array<number>(64).fill(1)]),
    ...part(0xc0, size),
    ...(extras ? part(0xed, words("Photoshop")) : []),
    ...part(0xda, [1, 1, 0, 0, 63, 0]), ...inside,
    0xff, 0xd9,
    ...(extras ? words("and a film clip on the end") : []),
  ]);
};

let n = 0;
export const freshToken = (): string => `token-${(n += 1).toString().padStart(40, "0")}`;
export const freshKey = (): string => `entry-${(n += 1).toString().padStart(20, "0")}`;

/** A phone that has opened the link and chosen a person. */
export const phone = async (t: Backend, name?: string) => {
  const token = freshToken();
  await t.mutation(api.family.join, { code: CODE, token });
  const see = async (): Promise<Snapshot> => {
    const s = await t.query(api.family.snapshot, { token });
    if (!s) throw new Error("signed out");
    return s;
  };
  const people = (await see()).participants;
  const id = (who: string): Id<"participants"> => {
    const p = people.find((x) => x.name === who);
    if (!p) throw new Error(`nobody called ${who}`);
    return p.id as Id<"participants">;
  };
  if (name) await t.mutation(api.family.chooseProfile, { token, participantId: id(name) });
  const add = (input: Partial<ActivityInput> & { who?: string[] } = {}, clientKey = freshKey()) => {
    const { who = name ? [name] : [], ...rest } = input;
    return t.mutation(api.activities.add, {
      token,
      clientKey,
      recordedBy: id(name ?? "Aroha"),
      date: "2027-01-02",
      type: "walking",
      minutes: 30,
      mode: who.length > 1 ? "family" : "individual",
      effort: null,
      note: null,
      ...rest,
      participantIds: who.map(id),
    });
  };
  return { token, see, id, add };
};

/** An instant in New Zealand daylight time. */
export const nz = (local: string): number => Date.parse(`${local}+13:00`);
