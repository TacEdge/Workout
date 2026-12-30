import type { ReactNode } from "react";
import { useMe } from "../data/family";
import { openSheet } from "../lib/router";
import { Avatar } from "./Avatar";

/** The top of every page but Home: its name, and whose phone this is. */
export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  const { me } = useMe();
  return (
    <header className="page-head">
      <div className="page-head-row">
        <h1>{title}</h1>
        <button type="button" className="me" onClick={() => openSheet({ name: "profile" })} aria-label={`${me.name}. Switch profile, picture and settings`}>
          <Avatar person={me} size={44} />
        </button>
      </div>
      {children}
    </header>
  );
}
