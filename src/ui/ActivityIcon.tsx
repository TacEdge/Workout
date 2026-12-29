import type { ReactElement } from "react";
import type { ActivityType } from "../../shared/model";

/** One pictogram for each activity, drawn as a set: 24 px grid, 2 px rounded lines, a solid head. */
const PATHS: Record<ActivityType, ReactElement> = {
  walking: (
    <>
      <circle cx="13" cy="3.6" r="2.1" fill="currentColor" stroke="none" />
      <path d="M12.6 8l-1.4 6.2 3.2 3L15.6 22M11.2 14.2L10 18l-2.6 4M12.6 8L9.2 9.6 8 13M12.6 8l2.4 3.4 3 .9" />
    </>
  ),
  running: (
    <>
      <circle cx="15.8" cy="3.8" r="2.1" fill="currentColor" stroke="none" />
      <path d="M13.4 8.2l-3.2 5 4 2.6-1.4 5.4M10.2 13.2L8 16.6l-4.8.2M13.4 8.2L9.2 7.6 6.6 10.6M13.4 8.2l2.8 3.2 3.8-.6" />
    </>
  ),
  cycling: (
    <>
      <circle cx="5.6" cy="16.4" r="3.9" />
      <circle cx="18.4" cy="16.4" r="3.9" />
      <path d="M5.6 16.4l3.6-7h6.2l3 7M9.2 9.4l3 7 3.2-7M7.6 9.4h3M14.6 6.4h2.4" />
      <path d="M5.6 16.4h6.6" />
    </>
  ),
  swimming: (
    <>
      <circle cx="18" cy="9.2" r="2.2" fill="currentColor" stroke="none" />
      <path d="M4 13.4l6.4-3.2L8 6.6l4.6-1.8 3.4 8.2" />
      <path d="M2 17.4c1.7 1.4 3.3 1.4 5 0s3.3-1.4 5 0 3.3 1.4 5 0 3.3-1.4 5 0M2 21.4c1.7 1.4 3.3 1.4 5 0s3.3-1.4 5 0 3.3 1.4 5 0 3.3-1.4 5 0" />
    </>
  ),
  strength: <path d="M7 5.5v13M17 5.5v13M3.4 8.6v6.8M20.6 8.6v6.8M7 12h10" />,
  fitness: (
    <>
      <circle cx="12" cy="4" r="2.1" fill="currentColor" stroke="none" />
      <path d="M12 8.4v5.8M12 8.6L6.4 4.4M12 8.6l5.6-4.2M12 14.2L7.6 21.4M12 14.2l4.4 7.2" />
    </>
  ),
  sports: (
    <>
      <circle cx="12" cy="12" r="9.2" />
      <path d="M12 2.8c-3 3-3.4 6.4-1.6 9.6M21 13.8c-4-1-7-.2-9 2.6M4.2 16.8c3.6-1.2 5.4-3 6.2-4.4 1.8.2 3.6 1.6 4.2 8.4" />
    </>
  ),
  hiking: (
    <>
      <path d="M2 20.4L9 7.6l4.2 7.6 2.2-3.6 6.6 8.8z" />
      <path d="M9 7.6V2.8l4 1.6-4 1.6" />
    </>
  ),
  stretching: (
    <>
      <circle cx="7" cy="7.6" r="2.1" fill="currentColor" stroke="none" />
      <path d="M12.6 14.2L8 21.6M12.6 14.2l4.6 7.4M12.6 14.2c.2-2.6-.6-4.4-2.2-5.8M10.4 8.4C10.4 4.8 7.6 2.4 3.4 2.6M10.6 8.6l5.2 1.8-3 3.4" />
    </>
  ),
  other: <path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z" />,
};

export function ActivityIcon({ type, size = 24 }: { type: ActivityType; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[type]}
    </svg>
  );
}
