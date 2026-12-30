import { Activity as ActivityMark, CloudOff, House, Plus, Target, Users } from "lucide-react";
import { longDay } from "../shared/dates";
import { FamilyProvider, useFamily, useMe } from "./data/family";
import { useToken } from "./data/session";
import { go, openSheet, useView, type Path } from "./lib/router";
import { Activity } from "./screens/Activity";
import { ChooseProfile } from "./screens/ChooseProfile";
import { Entry } from "./screens/Entry";
import { Family } from "./screens/Family";
import { Home } from "./screens/Home";
import { Progress } from "./screens/Progress";
import { DaySheet } from "./sheets/DaySheet";
import { GoalSheet } from "./sheets/GoalSheet";
import { InstallSheet } from "./sheets/InstallSheet";
import { LogSheet } from "./sheets/LogSheet";
import { PictureSheet } from "./sheets/PictureSheet";
import { ProfileSheet } from "./sheets/ProfileSheet";
import { SessionSheet } from "./sheets/SessionSheet";
import { WaitingSheet } from "./sheets/WaitingSheet";
import { Brand } from "./ui/Brand";
import { Celebrations } from "./ui/Celebrations";
import { HighFiveNews } from "./ui/HighFiveNews";
import { Button } from "./ui/parts";
import { Sheet } from "./ui/Sheet";
import { Toaster } from "./ui/Toaster";
import { closeSheet } from "./lib/router";

const TABS: { path: Path; label: string; Icon: typeof House }[] = [
  { path: "/", label: "Home", Icon: House },
  { path: "/activity", label: "Activity", Icon: ActivityMark },
  { path: "/progress", label: "Progress", Icon: Target },
  { path: "/family", label: "Family", Icon: Users },
];

function Nav() {
  const { path } = useView();
  const tab = ({ path: to, label, Icon }: (typeof TABS)[number]) => (
    <button key={to} type="button" className="tab" aria-current={path === to ? "page" : undefined} onClick={() => go(to)}>
      <Icon size={24} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
  return (
    <nav className="nav" aria-label="Main">
      {TABS.slice(0, 2).map(tab)}
      <button type="button" className="tab-log" onClick={() => openSheet({ name: "log" })} aria-label="Log activity">
        <i>
          <Plus size={30} strokeWidth={2.6} aria-hidden="true" />
        </i>
        <span>Log</span>
      </button>
      {TABS.slice(2).map(tab)}
    </nav>
  );
}

/** Said only when it matters: something is not saved, or what is showing may be out of date. */
function Connection() {
  const { online, waiting } = useMe();
  if (waiting.length > 0) {
    return (
      <button type="button" className="strip" data-tone="waiting" onClick={() => openSheet({ name: "waiting" })}>
        <CloudOff size={18} aria-hidden="true" />
        <span>
          <b>{waiting.length === 1 ? "1 activity is not saved yet" : `${waiting.length} activities are not saved yet`}</b>
        </span>
        <span>View</span>
      </button>
    );
  }
  if (online) return null;
  return (
    <p className="strip" role="status">
      <CloudOff size={18} aria-hidden="true" />
      <span>No connection. Showing the last update.</span>
    </p>
  );
}

function NotYet() {
  const { challenge, me } = useMe();
  return (
    <Sheet title="Almost time" foot={<Button onClick={closeSheet}>OK</Button>}>
      <p className="aside">You can log activities from {longDay(challenge.startDate)}.</p>
      {!me.goal && (
        <Button kind="outline" onClick={() => openSheet({ name: "goal" })}>
          Set a goal while you wait
        </Button>
      )}
    </Sheet>
  );
}

function Sheets() {
  const { sheet } = useView();
  const { progress, me } = useMe();
  switch (sheet?.name) {
    case "log":
      return progress.phase === "before" ? <NotYet /> : <LogSheet key={`${me.id}:${sheet.edit?.id ?? "new"}`} edit={sheet.edit} day={sheet.day} />;
    case "session":
      return <SessionSheet key={sheet.id} id={sheet.id} />;
    case "day":
      return <DaySheet key={`${sheet.personId}:${sheet.day}`} personId={sheet.personId} day={sheet.day} />;
    case "profile":
      return <ProfileSheet />;
    case "picture":
      return <PictureSheet key={me.id} />;
    case "goal":
      return <GoalSheet />;
    case "install":
      return <InstallSheet />;
    case "waiting":
      return <WaitingSheet />;
    case undefined:
      return null;
  }
}

function Inside() {
  const { me } = useFamily();
  const { path } = useView();
  if (!me) return <ChooseProfile />;
  return (
    <div className="shell">
      <Nav />
      <div className="shell-main">
        <Connection />
        <main key={path}>
          {path === "/" && <Home />}
          {path === "/activity" && <Activity />}
          {path === "/progress" && <Progress />}
          {path === "/family" && <Family />}
        </main>
      </div>
      <Sheets />
      <Celebrations />
      <HighFiveNews />
    </div>
  );
}

function Loading({ offline }: { offline: boolean }) {
  return (
    <main className="door">
      <div className="door-brand">
        <Brand large />
      </div>
      <p className="door-opening" role="status">
        {offline ? "Waiting for a connection" : "Loading"}
        <i aria-hidden="true" />
      </p>
    </main>
  );
}

export function App() {
  const token = useToken();
  return (
    <>
      {token ? (
        <FamilyProvider key={token} token={token} loading={(offline) => <Loading offline={offline} />}>
          <Inside />
        </FamilyProvider>
      ) : (
        <Entry />
      )}
      <Toaster />
    </>
  );
}
