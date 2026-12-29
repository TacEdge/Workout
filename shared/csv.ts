import { ACTIVITY_LABEL, EFFORT_LABEL, type Snapshot } from "./model";
import { stampIn, weekday } from "./dates";

/**
 * The family's records as a spreadsheet: one row for each person in each session, so summing a
 * column gives the same totals as the app. A family session's rows share a Session number.
 */

const cell = (value: string | number): string => {
  let text = String(value);
  // Excel runs a cell that starts with one of these as a formula. A note is only ever text.
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const CSV_HEADINGS = [
  "Date",
  "Day",
  "Participant",
  "Activity",
  "Minutes",
  "Effort",
  "Notes",
  "Workout",
  "Session",
  "People in session",
  "Recorded by",
  "Recorded at",
];

export const activityCsv = (snapshot: Snapshot): string => {
  const names = new Map(snapshot.participants.map((p) => [p.id, p.name]));
  const order = new Map(snapshot.participants.map((p, i) => [p.id, i]));
  const sessions = [...snapshot.activities].sort((a, b) =>
    a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1,
  );
  const rows = sessions.flatMap((a, i) =>
    [...a.participantIds]
      .sort((x, y) => (order.get(x) ?? 0) - (order.get(y) ?? 0))
      .map((id) => [
        a.date,
        weekday(a.date),
        names.get(id) ?? "",
        ACTIVITY_LABEL[a.type],
        a.minutes,
        a.effort ? EFFORT_LABEL[a.effort] : "",
        a.note ?? "",
        a.mode === "family" ? "Family" : "Individual",
        i + 1,
        a.participantIds.length,
        names.get(a.recordedBy) ?? "",
        stampIn(snapshot.challenge.timeZone, a.createdAt),
      ]),
  );
  // The byte order mark tells Excel the file is UTF-8, so macrons and emoji survive.
  return `\uFEFF${[CSV_HEADINGS, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
};
