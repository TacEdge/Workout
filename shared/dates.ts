/**
 * Calendar days, written "YYYY-MM-DD". A workout belongs to a calendar day in the challenge's own
 * time zone, never to an instant, so every comparison here is on plain days and nothing depends on
 * the phone's own zone.
 */

const DAY_MS = 86_400_000;

export const isDay = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const toUtc = (day: string): number => Date.parse(`${day}T00:00:00Z`);

export const addDays = (day: string, count: number): string =>
  new Date(toUtc(day) + count * DAY_MS).toISOString().slice(0, 10);

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string): number =>
  Math.round((toUtc(to) - toUtc(from)) / DAY_MS);

export const dayRange = (start: string, end: string): string[] =>
  Array.from({ length: Math.max(0, daysBetween(start, end) + 1) }, (_, i) => addDays(start, i));

const partsIn = (instant: number, timeZone: string): Record<string, number> => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  return Object.fromEntries(
    parts.filter((p) => p.type !== "literal").map((p) => [p.type, Number(p.value)]),
  );
};

const two = (n: number): string => String(n).padStart(2, "0");

/** The calendar day it is in `timeZone` at `instant`. */
export const dayIn = (timeZone: string, instant: number): string => {
  const p = partsIn(instant, timeZone);
  return `${p.year}-${two(p.month ?? 0)}-${two(p.day ?? 0)}`;
};

export const hourIn = (timeZone: string, instant: number): number =>
  partsIn(instant, timeZone).hour ?? 0;

/** "2027-01-03 08:15" in `timeZone`: for the spreadsheet. */
export const stampIn = (timeZone: string, instant: number): string => {
  const p = partsIn(instant, timeZone);
  return `${p.year}-${two(p.month ?? 0)}-${two(p.day ?? 0)} ${two(p.hour ?? 0)}:${two(p.minute ?? 0)}`;
};

/** The instant a calendar day begins in `timeZone`, daylight saving included. */
export const startOfDay = (day: string, timeZone: string): number => {
  const wanted = toUtc(day);
  let guess = wanted;
  // Two passes settle the offset, even when it changes between the first guess and the answer.
  for (let i = 0; i < 2; i += 1) {
    const p = partsIn(guess, timeZone);
    const shown = Date.UTC(
      p.year ?? 0,
      (p.month ?? 1) - 1,
      p.day ?? 1,
      p.hour ?? 0,
      p.minute ?? 0,
      p.second ?? 0,
    );
    guess += wanted - shown;
  }
  return guess;
};

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const weekdayIndex = (day: string): number => new Date(toUtc(day)).getUTCDay();
export const weekday = (day: string): string => WEEKDAYS[weekdayIndex(day)] ?? "";
export const dayOfMonth = (day: string): number => Number(day.slice(8, 10));
export const monthName = (day: string): string => MONTHS[Number(day.slice(5, 7)) - 1] ?? "";

/** "Saturday 2 January" */
export const longDay = (day: string): string =>
  `${weekday(day)} ${dayOfMonth(day)} ${monthName(day)}`;

/** "Sat 2 Jan" */
export const shortDay = (day: string): string =>
  `${weekday(day).slice(0, 3)} ${dayOfMonth(day)} ${monthName(day).slice(0, 3)}`;

/** "Today", "Yesterday" or "Sat 2 Jan". */
export const relativeDay = (day: string, today: string): string => {
  const gap = daysBetween(day, today);
  if (gap === 0) return "Today";
  if (gap === 1) return "Yesterday";
  return shortDay(day);
};

/** "2–14 January 2027", or "28 December 2026 – 3 January 2027" across months. */
export const rangeLabel = (start: string, end: string): string => {
  const year = end.slice(0, 4);
  if (start.slice(0, 7) === end.slice(0, 7)) {
    return `${dayOfMonth(start)}–${dayOfMonth(end)} ${monthName(end)} ${year}`;
  }
  const startYear = start.slice(0, 4) === year ? "" : ` ${start.slice(0, 4)}`;
  return `${dayOfMonth(start)} ${monthName(start)}${startYear} – ${dayOfMonth(end)} ${monthName(end)} ${year}`;
};
