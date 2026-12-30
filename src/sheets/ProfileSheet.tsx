import { useState } from "react";
import { Camera, LogOut, Smartphone, Target, UserPlus } from "lucide-react";
import { useConvex } from "convex/react";
import { api } from "../../convex/_generated/api";
import { PRODUCT } from "../../shared/product";
import { goalAmount } from "../../shared/stats";
import { useMe } from "../data/family";
import { session } from "../data/session";
import { askToInstall, useInstall } from "../lib/install";
import { inviteLink } from "../lib/invite";
import { closeSheet, openSheet, resetView } from "../lib/router";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/parts";
import { Sheet } from "../ui/Sheet";
import { toast } from "../ui/toast";

export const shareInvite = async (challengeName: string): Promise<void> => {
  const code = session.code();
  if (!code) return;
  const url = inviteLink(code);
  if (navigator.share) {
    try {
      await navigator.share({ title: PRODUCT, text: `Join our ${challengeName}`, url });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast("plain", "Family link copied", "Send it only to family.");
  } catch {
    toast("problem", "The link could not be copied");
  }
};

export function ProfileSheet() {
  const { me, participants, chooseProfile, challenge, waiting } = useMe();
  const install = useInstall();
  const convex = useConvex();
  const [leaving, setLeaving] = useState(false);

  const change = async (id: string): Promise<void> => {
    const result = await chooseProfile(id);
    if (result.state === "saved") {
      closeSheet();
      toast("plain", `Now using ${participants.find((p) => p.id === id)?.name ?? ""}`);
    } else toast("problem", "Not changed", result.state === "refused" ? result.message : "Try again when you are back online.");
  };

  const leave = (): void => {
    const token = session.token();
    if (token) void convex.mutation(api.family.leave, { token }).catch(() => undefined);
    resetView();
    session.end(null);
  };

  return (
    <Sheet title="Who is using this phone?">
      <button type="button" className="my-face" onClick={() => openSheet({ name: "picture" })}>
        <span className="my-face-picture">
          <Avatar person={me} size={96} />
          <span className="my-face-badge">
            <Camera size={18} aria-hidden="true" />
          </span>
        </span>
        <span className="my-face-text">
          <b>{me.name}</b>
          <span>Change my picture</span>
        </span>
      </button>
      <section className="switch" aria-labelledby="switch">
        <h3 id="switch">Someone else?</h3>
        <ul className="profiles">
          {participants
            .filter((p) => p.id !== me.id)
            .map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => void change(p.id)}>
                  <Avatar person={p} size={56} />
                  <span>{p.name}</span>
                </button>
              </li>
            ))}
        </ul>
      </section>
      <ul className="menu">
        <li>
          <button type="button" onClick={() => openSheet({ name: "goal" })}>
            <Target size={22} aria-hidden="true" />
            <span>{me.goal ? "Change my goal" : "Set a goal"}</span>
            {me.goal && <small>{goalAmount(me.goal, me.goal.target)}</small>}
          </button>
        </li>
        {install !== "installed" && (
          <li>
            <button type="button" onClick={() => (install === "prompt" ? void askToInstall() : openSheet({ name: "install" }))}>
              <Smartphone size={22} aria-hidden="true" />
              <span>Add to home screen</span>
            </button>
          </li>
        )}
        <li>
          <button type="button" onClick={() => void shareInvite(challenge.name)}>
            <UserPlus size={22} aria-hidden="true" />
            <span>Share the family link</span>
          </button>
        </li>
        <li>
          <button type="button" onClick={() => setLeaving(true)}>
            <LogOut size={22} aria-hidden="true" />
            <span>Sign this phone out</span>
          </button>
        </li>
      </ul>
      {leaving && (
        <div className="confirm" role="group" aria-label="Sign this phone out?">
          <p>
            {waiting.length > 0
              ? `${waiting.length === 1 ? "One activity" : `${waiting.length} activities`} on this phone would be lost. Everything already saved stays.`
              : "Everything saved stays. You will need the family link to come back."}
          </p>
          <div className="button-pair">
            <Button kind="outline" onClick={() => setLeaving(false)}>
              Stay
            </Button>
            <Button kind="danger" onClick={leave}>
              Sign out
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
