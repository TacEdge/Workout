import { dayOfMonth, longDay } from "../../shared/dates";
import type { FamilyStats } from "../../shared/stats";

/**
 * The family's mountain. Each day is a peak, as high as the workouts recorded that day; a flag flies
 * from any day everyone was active. Days still to come are an outline, waiting to be climbed. One measure, one hue: the
 * darker side of a peak is only its shade.
 */

const WIDTH = 390;
const FLOOR = 128;
const TALLEST = 100;
const TO_COME = 22;
const EDGE = 18;

export interface RidgePeak {
  day: string;
  x: number;
  height: number;
  workouts: number;
  everyone: boolean;
}

export const ridgePeaks = (days: string[], stats: FamilyStats, people: number, tallest = TALLEST, width = WIDTH, edge = EDGE): RidgePeak[] => {
  const most = Math.max(people, ...days.map((d) => stats.workoutsByDay.get(d) ?? 0));
  const slot = (width - edge * 2) / days.length;
  return days.map((day, i) => {
    const workouts = stats.workoutsByDay.get(day) ?? 0;
    return {
      day,
      x: edge + slot * (i + 0.5),
      height: workouts === 0 ? 0 : 12 + (workouts / most) * (tallest - 12),
      workouts,
      everyone: people > 1 && stats.activeByDay.get(day)?.size === people,
    };
  });
};

/** Both faces of a peak, as polygon points: the lit side and the shaded side. */
export const peakFaces = (x: number, height: number, half: number, floor: number): { lit: string; shade: string } => {
  const top = floor - height;
  const fold = [
    [x, top],
    [x + half * 0.16, top + height * 0.34],
    [x - half * 0.06, top + height * 0.58],
    [x + half * 0.2, floor],
  ];
  const text = (points: number[][]) => points.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ");
  return {
    lit: text([[x - half, floor], ...fold]),
    shade: text([...fold, [x + half, floor]]),
  };
};

interface RidgeProps {
  days: string[];
  stats: FamilyStats;
  people: number;
  today: string;
}

export function Ridge({ days, stats, people, today }: RidgeProps) {
  const peaks = ridgePeaks(days, stats, people);
  const slot = (WIDTH - EDGE * 2) / days.length;
  // The tallest stand at the back, so a small day is never hidden behind a big one.
  const order = [...peaks].sort((a, b) => b.height - a.height);
  // Before anything is recorded there is no range to leave room for.
  const top = days[0] !== undefined && today < days[0] ? 84 : 0;
  const spoken = peaks
    .filter((p) => p.day <= today)
    .map((p) => `${longDay(p.day)}: ${p.workouts}`)
    .join(". ");

  return (
    <div className="ridge">
      <svg viewBox={`0 ${top} ${WIDTH} ${FLOOR + 26 - top}`} role="img" aria-label={`Family workouts each day. ${spoken || "The challenge has not started."}`}>
        {peaks.map((p) => {
          if (p.day <= today) return null;
          const half = slot * 0.62;
          const line = `M${(p.x - half).toFixed(1)} ${FLOOR}L${p.x.toFixed(1)} ${FLOOR - TO_COME}L${(p.x + half).toFixed(1)} ${FLOOR}`;
          return <path key={p.day} className="ridge-to-come" d={line} />;
        })}
        <path className="ridge-floor" d={`M0 ${FLOOR}H${WIDTH}`} />
        {order.map((p) => {
          if (p.height === 0) return null;
          const { lit, shade } = peakFaces(p.x, p.height, slot * 0.92, FLOOR);
          return (
            <g key={p.day} className="ridge-peak">
              <polygon className="ridge-lit" points={lit} />
              <polygon className="ridge-shade" points={shade} />
            </g>
          );
        })}
        {peaks.map((p) =>
          p.everyone ? (
            <path key={p.day} className="ridge-flag" d={`M${p.x} ${FLOOR - p.height + 1}v-15l9 3.6-9 3.6`} />
          ) : null,
        )}
        {peaks.map((p) => (
          <text key={p.day} className="ridge-day" data-today={p.day === today || undefined} data-future={p.day > today || undefined} x={p.x} y={FLOOR + 17} textAnchor="middle">
            {dayOfMonth(p.day)}
          </text>
        ))}
        {peaks.map((p) => (p.day === today ? <circle key={p.day} className="ridge-today" cx={p.x} cy={FLOOR + 23} r="2" /> : null))}
      </svg>
    </div>
  );
}
