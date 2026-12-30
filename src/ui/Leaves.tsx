import { useMemo, type CSSProperties } from "react";

/** A flurry of lime leaves. Decoration only, and still for anyone who asked their phone for less motion. */
export function Leaves({ count = 26, small = false }: { count?: number; small?: boolean }) {
  const leaves = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
        const reach = small ? 34 + Math.random() * 46 : 110 + Math.random() * 170;
        return {
          "--x": `${Math.cos(angle) * reach}px`,
          "--y": `${Math.sin(angle) * reach - (small ? 70 : 50)}px`,
          "--turn": `${Math.random() * 720 - 360}deg`,
          "--wait": `${Math.random() * 180}ms`,
          "--size": `${small ? 7 + Math.random() * 7 : 10 + Math.random() * 14}px`,
          "--shade": ["var(--lime)", "var(--lime)", "var(--te-cream)", "var(--te-olive)"][i % 4],
        } as CSSProperties;
      }),
    [count, small],
  );
  return (
    <span className="leaves" aria-hidden="true">
      {leaves.map((style, i) => (
        <svg key={i} viewBox="0 0 24 24" style={style}>
          <path d="M3 21C2 10 9 3 21 3c0 12-7 19-18 18z" />
        </svg>
      ))}
    </span>
  );
}
