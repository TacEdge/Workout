import type { ReactElement } from "react";
import type { AvatarKey, Participant } from "../../shared/model";
import { usePicture } from "../data/pictures";

/** Six animals of Aotearoa, one for each person to start with: told apart by shape first, colour second. */

const INK = "#17210F";

const FACES: Record<AvatarKey, { ground: string; face: ReactElement }> = {
  kiwi: {
    ground: "#E8C983",
    face: (
      <>
        <path d="M14 64c0-22 5-39 22-39 15 0 22 10 22 24 0 8-1 15-1 15z" fill="#7A5230" />
        <path d="M21 64c1-12 5-20 9-24M32 64c0-9 2-16 5-21M43 64c0-7 0-12 2-17" stroke="#5B3B20" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M25 36C14 39 6 48 3 61c7-9 14-15 25-18z" fill="#F7E8C6" />
        <circle cx="33" cy="36" r="3.8" fill={INK} />
        <circle cx="34.4" cy="34.7" r="1.3" fill="#fff" />
      </>
    ),
  },
  orca: {
    ground: "#8FC6D6",
    face: (
      <>
        <path d="M38 6c-3 5-5 10-5 16h13c0-6-3-12-8-16z" fill={INK} />
        <path d="M5 42C7 27 19 18 34 18c17 0 28 13 28 30v16H20C10 60 5 52 5 42z" fill={INK} />
        <path d="M5 43c5 6 14 9 25 8 9-1 13 5 13 13H20C10 60 5 52 5 43z" fill="#F7F5EC" />
        <ellipse cx="28" cy="32" rx="7.5" ry="4.4" transform="rotate(-18 28 32)" fill="#F7F5EC" />
        <circle cx="17.5" cy="36.5" r="2.6" fill="#fff" />
        <circle cx="17.2" cy="36.7" r="1.5" fill={INK} />
      </>
    ),
  },
  ruru: {
    ground: "#C7B3DB",
    face: (
      <>
        <path d="M9 64V31c0-6 0-12-1-18 6 1 10 4 13 7h22c3-3 7-6 13-7-1 6-1 12-1 18v33z" fill="#6B4A35" />
        <circle cx="21.5" cy="33" r="12.5" fill="#D9BE96" />
        <circle cx="42.5" cy="33" r="12.5" fill="#D9BE96" />
        <circle cx="21.5" cy="33" r="7.6" fill="#F3D34A" />
        <circle cx="42.5" cy="33" r="7.6" fill="#F3D34A" />
        <circle cx="21.5" cy="33" r="4.4" fill={INK} />
        <circle cx="42.5" cy="33" r="4.4" fill={INK} />
        <circle cx="23" cy="31.4" r="1.4" fill="#fff" />
        <circle cx="44" cy="31.4" r="1.4" fill="#fff" />
        <path d="M27.5 40h9L32 49z" fill="#2E2A22" />
        <path d="M18 54l3 4 3-4M29 57l3 4 3-4M40 54l3 4 3-4" stroke="#D9BE96" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  },
  gecko: {
    ground: "#1E4A26",
    face: (
      <>
        <path d="M18 64c0-6-1-10-4-15-5-7-6-15-3-22C14 18 22 13 32 13s18 5 21 14c3 7 2 15-3 22-3 5-4 9-4 15z" fill="#A9D13C" />
        <path d="M32 13c-2 7-2 12 0 17 2-5 2-10 0-17z" fill="#7FA824" />
        <circle cx="14" cy="28" r="8.6" fill="#A9D13C" />
        <circle cx="50" cy="28" r="8.6" fill="#A9D13C" />
        <circle cx="14" cy="28" r="6" fill="#FFF6D6" />
        <circle cx="50" cy="28" r="6" fill="#FFF6D6" />
        <rect x="12.4" y="23.4" width="3.2" height="9.2" rx="1.6" fill={INK} />
        <rect x="48.4" y="23.4" width="3.2" height="9.2" rx="1.6" fill={INK} />
        <path d="M20 43c7 6 17 6 24 0" stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        <circle cx="29" cy="36" r="1.2" fill={INK} />
        <circle cx="35" cy="36" r="1.2" fill={INK} />
      </>
    ),
  },
  korora: {
    ground: "#F2B8A2",
    face: (
      <>
        <path d="M8 64V37c0-16 10-27 24-27s24 11 24 27v27z" fill="#3F6C93" />
        <path d="M15 64V44c0-9 6-14 11-14 4 0 6 3 6 3s2-3 6-3c5 0 11 5 11 14v20z" fill="#F7F5EC" />
        <circle cx="22.5" cy="38" r="3.3" fill={INK} />
        <circle cx="41.5" cy="38" r="3.3" fill={INK} />
        <circle cx="23.7" cy="36.9" r="1.1" fill="#fff" />
        <circle cx="42.7" cy="36.9" r="1.1" fill="#fff" />
        <path d="M26 43.5c2-3.4 10-3.4 12 0L32 51z" fill="#2B2F33" />
      </>
    ),
  },
  kea: {
    ground: "#EE9A4D",
    face: (
      <>
        <path d="M14 64c-3-9-4-17-2-26C15 23 25 13 38 13c11 0 19 8 19 20 0 13-4 21-4 31z" fill="#5E7431" />
        <path d="M20 64c0-7 1-12 5-16M32 64c0-6 1-11 5-15M44 64c0-5 1-10 4-14" stroke="#43551F" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M27 30C17 28 8 32 5 41c-1 5 1 11 4 14 1-7 5-11 12-12 6-1 9-6 6-13z" fill="#2E3130" />
        <path d="M18 43c-1 4 1 7 4 8 3-3 4-6 4-11z" fill="#4A4E4C" />
        <circle cx="35" cy="28" r="5.2" fill="#F3D34A" />
        <circle cx="35" cy="28" r="3.4" fill={INK} />
        <circle cx="36.2" cy="26.9" r="1.1" fill="#fff" />
      </>
    ),
  },
};

export const avatarMarkup = FACES;

interface AvatarProps {
  person: Pick<Participant, "id" | "avatar" | "picture">;
  size?: number;
  /** A lime ring with a tick: this person has done it. */
  done?: boolean;
}

/** Their own picture, or their animal. Decorative wherever the name is beside it; the caller names it otherwise. */
export function Avatar({ person, size = 44, done = false }: AvatarProps) {
  const { ground, face } = FACES[person.avatar];
  const picture = usePicture(person);
  return (
    <span className="avatar" data-done={done || undefined} style={{ width: size, height: size }}>
      {picture ? (
        <img className="avatar-face" src={picture} width={size} height={size} alt="" draggable={false} />
      ) : (
        <svg className="avatar-face" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
          <rect width="64" height="64" fill={ground} />
          {face}
        </svg>
      )}
      {done && (
        <svg className="avatar-tick" viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="9" />
          <path d="M5.8 10.4l2.8 2.8 5.6-6" />
        </svg>
      )}
    </span>
  );
}

export function AvatarStack({ people, size = 28, max = 6 }: { people: Participant[]; size?: number; max?: number }) {
  return (
    <span className="avatar-stack" aria-hidden="true">
      {people.slice(0, max).map((p) => (
        <Avatar key={p.id} person={p} size={size} />
      ))}
    </span>
  );
}
