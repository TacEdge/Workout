import { useState } from "react";
import { TAGLINE } from "../../shared/product";
import { useFamily } from "../data/family";
import { Avatar } from "../ui/Avatar";
import { Brand } from "../ui/Brand";

export function ChooseProfile() {
  const { participants, chooseProfile } = useFamily();
  const [choosing, setChoosing] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const choose = async (id: string): Promise<void> => {
    if (choosing) return;
    setChoosing(id);
    setProblem(null);
    const result = await chooseProfile(id);
    if (result.state !== "saved") {
      setChoosing(null);
      setProblem(result.state === "refused" ? result.message : "No connection. Try again in a moment.");
    }
  };

  return (
    <main className="door door-choose">
      <div className="door-brand" data-small>
        <Brand />
        <p>{TAGLINE}</p>
      </div>
      <h1>Who are you?</h1>
      <ul className="faces">
        {participants.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => void choose(p.id)} aria-busy={choosing === p.id} data-dim={(choosing && choosing !== p.id) || undefined}>
              <Avatar person={p} size={96} />
              <span>{p.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {problem && (
        <p className="form-problem" role="alert">
          {problem}
        </p>
      )}
    </main>
  );
}
