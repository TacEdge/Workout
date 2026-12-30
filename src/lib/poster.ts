import { ACHIEVEMENT_INFO, type Earned } from "../../shared/achievements";
import { dayOfMonth, rangeLabel } from "../../shared/dates";
import type { Challenge, Participant } from "../../shared/model";
import { TAGLINE } from "../../shared/product";
import { duration, type FamilyStats } from "../../shared/stats";
import { activities } from "../../shared/words";
import { pictures } from "../data/pictures";
import { peakFaces, ridgePeaks } from "../ui/Ridge";
import familyFit from "../ui/family-fit.svg";
import lockup from "../ui/tacedge-lockup-cream.svg";

/**
 * The family's picture: one tall image with the range they built and what they did. Drawn on this
 * phone, so nothing about the family goes anywhere to make it.
 */

const W = 1080;
const H = 1620;
const FOREST = "#112411";
const LINE = "#1B331A";
const LIME = "#BCD747";
const SHADE = "#86A02A";
const CREAM = "#F7F5EC";
const SAGE = "#B2B594";
const M = 80;

interface Poster {
  challenge: Challenge;
  participants: Participant[];
  stats: FamilyStats;
  earned: Earned[];
  days: string[];
}

const loadImage = (source: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The picture's artwork did not load"));
    image.src = source;
  });

/** The app's own drawings, taken from the page so the picture always matches them. */
const drawSvg = async (markup: string, size: number): Promise<HTMLImageElement> =>
  loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup.replace("<svg", `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"`))}`);

export const drawPoster = async ({ challenge, participants, stats, earned, days }: Poster): Promise<File> => {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { avatarMarkup } = await import("../ui/Avatar");
  const { createElement } = await import("react");
  await Promise.all([document.fonts.load("700 80px Play"), document.fonts.load("500 30px 'Be Vietnam Pro'"), document.fonts.load("600 30px 'Be Vietnam Pro'")]);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d");
  if (!c) throw new Error("This phone cannot draw the picture");

  c.fillStyle = FOREST;
  c.fillRect(0, 0, W, H);
  c.strokeStyle = LINE;
  c.lineWidth = 3;
  for (let i = 0; i < 9; i += 1) {
    c.beginPath();
    c.ellipse(W * 0.86, 120, 160 + i * 86, 90 + i * 64, -0.35, 0, Math.PI * 2);
    c.stroke();
  }

  const mark = await loadImage(lockup);
  c.drawImage(mark, M, 78, 260, (260 * 391) / 1978);
  c.drawImage(await loadImage(familyFit), M + 284, 73, 266, (266 * 1060) / 4611);
  c.textBaseline = "alphabetic";

  c.fillStyle = CREAM;
  c.font = "700 92px Play";
  c.fillText("We did it, together", M, 262, W - M * 2);
  c.fillStyle = SAGE;
  c.font = "500 34px 'Be Vietnam Pro'";
  c.fillText(rangeLabel(challenge.startDate, challenge.endDate), M, 320);
  c.fillStyle = LIME;
  c.font = "600 34px 'Be Vietnam Pro'";
  c.textAlign = "right";
  c.fillText(TAGLINE, W - M, 320);
  c.textAlign = "left";

  // The range.
  const floor = 790;
  const slot = (W - 100) / days.length;
  const peaks = ridgePeaks(days, stats, participants.length, 380, W, 50);
  const polygon = (points: string, fill: string): void => {
    c.beginPath();
    for (const [i, point] of points.split(" ").entries()) {
      const [x = 0, y = 0] = point.split(",").map(Number);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    c.strokeStyle = FOREST;
    c.lineWidth = 3;
    c.lineJoin = "round";
  };
  c.strokeStyle = "#33502F";
  c.beginPath();
  c.moveTo(0, floor);
  c.lineTo(W, floor);
  c.stroke();
  for (const p of [...peaks].sort((a, b) => b.height - a.height)) {
    if (p.height === 0) continue;
    const { lit, shade } = peakFaces(p.x, p.height, slot * 0.92, floor);
    polygon(shade, SHADE);
    c.stroke();
    polygon(lit, LIME);
    c.stroke();
    polygon(lit, LIME);
    polygon(shade, SHADE);
  }
  for (const p of peaks) {
    if (p.everyone) {
      c.fillStyle = CREAM;
      c.fillRect(p.x - 2.5, floor - p.height - 42, 5, 44);
      c.beginPath();
      c.moveTo(p.x, floor - p.height - 42);
      c.lineTo(p.x + 28, floor - p.height - 31);
      c.lineTo(p.x, floor - p.height - 20);
      c.fill();
    }
    c.fillStyle = SAGE;
    c.font = "500 26px 'Be Vietnam Pro'";
    c.textAlign = "center";
    c.fillText(String(dayOfMonth(p.day)), p.x, floor + 42);
  }
  c.textAlign = "left";

  // Three figures.
  const figures: [string, string][] = [
    [String(stats.workouts), stats.workouts === 1 ? "activity" : "activities"],
    [duration(stats.minutes), "active time"],
    [String(stats.familySessions), stats.familySessions === 1 ? "shared activity" : "shared activities"],
  ];
  const third = (W - M * 2) / 3;
  for (const [i, [value, label]] of figures.entries()) {
    c.fillStyle = LIME;
    c.font = "700 76px Play";
    c.fillText(value, M + third * i, 960, third - 24);
    c.fillStyle = CREAM;
    c.font = "500 30px 'Be Vietnam Pro'";
    c.fillText(label, M + third * i, 1004, third - 24);
  }

  // Everyone, in the family's own order.
  const columns = 3;
  const cell = (W - M * 2) / columns;
  for (const [i, person] of participants.entries()) {
    const x = M + (i % columns) * cell;
    const y = 1072 + Math.floor(i / columns) * 156;
    const { ground, face } = avatarMarkup[person.avatar];
    const picture = pictures.of(person);
    const art = picture
      ? await loadImage(picture)
      : await drawSvg(
          renderToStaticMarkup(createElement("svg", { viewBox: "0 0 64 64" }, createElement("rect", { width: 64, height: 64, fill: ground }), face)),
          192,
        );
    c.save();
    c.beginPath();
    c.arc(x + 48, y + 48, 48, 0, Math.PI * 2);
    c.clip();
    c.drawImage(art, x, y, 96, 96);
    c.restore();
    c.fillStyle = CREAM;
    c.font = "600 32px 'Be Vietnam Pro'";
    c.fillText(person.name, x + 114, y + 42, cell - 126);
    c.fillStyle = SAGE;
    c.font = "500 26px 'Be Vietnam Pro'";
    const count = stats.people.get(person.id)?.workouts ?? 0;
    c.fillText(activities(count), x + 114, y + 80, cell - 126);
  }

  // What the family earned.
  const family = earned.filter((e) => e.participantId === null).map((e) => ACHIEVEMENT_INFO[e.key].title);
  if (family.length > 0) {
    c.font = "600 28px 'Be Vietnam Pro'";
    let x = M;
    let y = 1412;
    for (const title of family.reverse()) {
      const width = c.measureText(title).width + 52;
      if (x + width > W - M) {
        x = M;
        y += 76;
      }
      c.fillStyle = LIME;
      c.beginPath();
      c.roundRect(x, y, width, 60, 30);
      c.fill();
      c.fillStyle = FOREST;
      c.fillText(title, x + 26, y + 40);
      x += width + 16;
    }
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("This phone could not make the picture");
  return new File([blob], `family-fit-${challenge.startDate.slice(0, 4)}.png`, { type: "image/png" });
};
