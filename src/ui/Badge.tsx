import type { ReactElement } from "react";
import type { AchievementKey } from "../../shared/achievements";

/**
 * The achievement badges. One cut-stone shape, in the brand mark's own facets, with a different
 * scene on each. Earned is Lime Leaf on Forest; still to come is the same shape in outline.
 */

const LIME = "var(--badge-lime)";
const PALE = "var(--badge-pale)";
const DIM = "var(--badge-dim)";

const line = { fill: "none", strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

const SCENES: Record<AchievementKey, ReactElement> = {
  "first-move": (
    <>
      <path d="M27 60c5 0 7-2 10-2h28c6 0 9 3 9 9v3H27z" fill={LIME} />
      <path d="M27 60V44l8 4 6-5c5 8 13 13 24 15z" fill={PALE} />
      <path d="M41 52l5-4M48 56l4-4" stroke={DIM} strokeWidth="2.6" {...line} />
      <path d="M14 50h8M11 58h11M16 66h6" stroke={LIME} strokeWidth="3" {...line} />
    </>
  ),
  "on-a-roll": (
    <>
      <circle cx="28" cy="62" r="8" fill={DIM} />
      <circle cx="45" cy="54" r="11" fill={PALE} />
      <circle cx="68" cy="42" r="15" fill={LIME} />
      <path d="M61 42l5 5 10-11" stroke="var(--badge-ground)" strokeWidth="4" {...line} />
      <path d="M20 74h56" stroke={DIM} strokeWidth="3" {...line} />
    </>
  ),
  "mix-it-up": (
    <>
      <circle cx="38" cy="40" r="14" fill={LIME} />
      <path d="M64 27l15 26H49z" fill={PALE} />
      <rect x="37" y="51" width="22" height="22" rx="4" fill={DIM} />
    </>
  ),
  "halfway-hero": (
    <>
      <path d="M16 72l32-44 32 44z" fill={DIM} />
      <path d="M16 72l16-22 8 6 8-8 8 8 8-6 16 22z" fill={LIME} />
      <path d="M48 48V34l11 4.5L48 43" fill={PALE} stroke={PALE} strokeWidth="2.4" strokeLinejoin="round" />
    </>
  ),
  "goal-crusher": (
    <>
      <circle cx="46" cy="51" r="22" fill={DIM} />
      <circle cx="46" cy="51" r="15" fill={PALE} />
      <circle cx="46" cy="51" r="8" fill={LIME} />
      <path d="M46 51l24-24" stroke="var(--badge-ground)" strokeWidth="7" {...line} />
      <path d="M46 51l24-24M70 27v-8M70 27h8" stroke={LIME} strokeWidth="3.6" {...line} />
    </>
  ),
  "all-in": (
    <>
      <circle cx="48" cy="48" r="24" stroke={DIM} strokeWidth="4" fill="none" />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <circle key={a} cx="48" cy="24" r="8" fill={a % 120 === 0 ? LIME : PALE} transform={`rotate(${a} 48 48)`} />
      ))}
      <path d="M40 48l6 6 11-12" stroke={LIME} strokeWidth="5" {...line} />
    </>
  ),
  "family-time": (
    <>
      <circle cx="33" cy="37" r="8.4" fill={PALE} />
      <circle cx="63" cy="37" r="8.4" fill={PALE} />
      <path d="M18 70c0-13 6-20 15-20 6 0 10 3 12 8M78 70c0-13-6-20-15-20-6 0-10 3-12 8" fill={PALE} />
      <circle cx="48" cy="49" r="7" fill={LIME} />
      <path d="M35 73c0-10 5-15 13-15s13 5 13 15z" fill={LIME} />
    </>
  ),
  "stronger-together": (
    <>
      <text x="48" y="60" textAnchor="middle" className="badge-number" fill={LIME}>
        25
      </text>
      <path d="M30 70h36" stroke={PALE} strokeWidth="3.4" {...line} />
    </>
  ),
  "team-fifty": (
    <>
      <text x="48" y="60" textAnchor="middle" className="badge-number" fill={LIME}>
        50
      </text>
      <path d="M26 70h44M32 77h32" stroke={PALE} strokeWidth="3.4" {...line} />
    </>
  ),
  "challenge-complete": (
    <>
      <path d="M12 74l22-32 10 14 14-20 26 38z" fill={DIM} />
      <path d="M58 36l26 38H56l6-14z" fill={PALE} />
      <path d="M58 36l-6 8 5 4 5-3 4 3z" fill={LIME} />
      <path d="M58 36V16l15 6-15 6" fill={LIME} stroke={LIME} strokeWidth="3" strokeLinejoin="round" />
    </>
  ),
};

export function Badge({ id, earned, size = 72 }: { id: AchievementKey; earned: boolean; size?: number }) {
  return (
    <svg className="badge" data-earned={earned || undefined} viewBox="0 0 96 96" width={size} height={size} aria-hidden="true">
      <path className="badge-stone" d="M31 5h34q4 0 7 3l17 18q3 3 3 7v31q0 4-3 7L73 88q-3 3-7 3H30q-4 0-7-3L7 71q-3-3-3-7V33q0-4 3-7L24 8q3-3 7-3z" />
      <path className="badge-facet" d="M31 5h34q4 0 7 3l17 18q3 3 3 7L48 14 4 33q0-4 3-7L24 8q3-3 7-3z" />
      {SCENES[id]}
    </svg>
  );
}
