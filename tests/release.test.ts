import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { TRY_OUT } from "../dev/example";
import { fingerprintOf, settingsFrom } from "../scripts/settings";

const file = readFileSync("challenge.json", "utf8");
const good = {
  CONVEX_DEPLOY_KEY: "prod:made-up-123|bm90IGEga2V5",
  FAMILY_NAMES: "Aroha, Ben, Nana Jo, Tess, Max, Poppy",
  FAMILY_CODE: "KTVE-2027-DEMQ-4W8R",
};
const problems = (change: Partial<typeof good>): string => {
  const result = settingsFrom("production", { ...good, ...change }, file);
  return "problems" in result ? result.problems.join(" ") : "";
};

describe("the production settings", () => {
  it("are the family from the secrets, on the dates in challenge.json", () => {
    const result = settingsFrom("production", good, file);
    expect(result).toMatchObject({
      target: "production",
      challenge: {
        participants: ["Aroha", "Ben", "Nana Jo", "Tess", "Max", "Poppy"],
        startDate: "2027-01-02",
        endDate: "2027-01-14",
        timeZone: "Pacific/Auckland",
      },
    });
  });

  it("are refused when a secret is missing, mixed up or weak, and all of it is said at once", () => {
    expect(problems({ CONVEX_DEPLOY_KEY: "dev:made-up-123|x" })).toContain('a "dev" key');
    expect(problems({ FAMILY_CODE: TRY_OUT.code })).toContain("development site's code");
    expect(problems({ FAMILY_CODE: TRY_OUT.code.replaceAll("-", "").toLowerCase() })).toContain("development site's code");
    expect(problems({ FAMILY_CODE: "FAMILYFIT" })).toContain("shorter than 12");
    expect(problems({ FAMILY_CODE: "1111-2222-1111" })).toContain("too easy to guess");
    expect(problems({ FAMILY_NAMES: "Aroha" })).toContain("has 1 names");
    const all = problems({ CONVEX_DEPLOY_KEY: "", FAMILY_NAMES: "", FAMILY_CODE: "" });
    for (const name of ["CONVEX_DEPLOY_KEY", "FAMILY_NAMES", "FAMILY_CODE"]) expect(all).toContain(name);
  });

  it("have a fingerprint that changes with any name, the order, a date or the code, and gives none away", () => {
    const base = { ...TRY_OUT };
    const [a = "", b = "", ...rest] = base.participants;
    const prints = [
      base,
      { ...base, participants: [b, a, ...rest] },
      { ...base, participants: [`${a}s`, b, ...rest] },
      { ...base, endDate: "2027-01-09" },
      { ...base, code: "KTVE-2027-DEMQ" },
    ].map(fingerprintOf);
    expect(new Set(prints).size).toBe(prints.length);
    expect(fingerprintOf({ ...base, code: base.code.replaceAll("-", " ") })).toBe(prints[0]);
    for (const p of prints) expect(p).toMatch(/^[0-9a-f]{12}$/);
  });
});
