import { useCallback, useEffect, useRef, useState } from "react";
import { useConvex, useConvexConnectionState } from "convex/react";
import { api } from "../../convex/_generated/api";
import { MIN_CODE } from "../../shared/model";
import { refusal } from "../data/errors";
import { session } from "../data/session";
import { codeFrom, codeInAddress } from "../lib/invite";
import { randomKey } from "../lib/platform";
import { tidyAddress } from "../lib/router";
import { Brand } from "../ui/Brand";
import { Button } from "../ui/parts";

/** The front door. A family link walks straight in; otherwise the family code is typed here. */
export function Entry() {
  const convex = useConvex();
  const { isWebSocketConnected: connected } = useConvexConnectionState();
  const [typed, setTyped] = useState("");
  const [opening, setOpening] = useState(() => codeInAddress() !== null);
  const [slow, setSlow] = useState(false);
  const [problem, setProblem] = useState<string | null>(session.notice());
  // One key for this phone, whatever number of tries it takes.
  const token = useRef(randomKey());

  const join = useCallback(
    async (code: string): Promise<void> => {
      setOpening(true);
      setProblem(null);
      try {
        await convex.mutation(api.family.join, { code, token: token.current });
        session.start(token.current, code);
        tidyAddress();
      } catch (error) {
        setProblem(refusal(error).message);
        setOpening(false);
      }
    },
    [convex],
  );

  const started = useRef(false);
  useEffect(() => {
    const code = codeInAddress();
    if (!code || started.current) return;
    started.current = true;
    void join(code);
  }, [join]);

  // A second link tapped while this page is already open.
  useEffect(() => {
    const look = (): void => {
      const code = codeInAddress();
      if (code) void join(code);
    };
    window.addEventListener("hashchange", look);
    return () => window.removeEventListener("hashchange", look);
  }, [join]);

  useEffect(() => {
    if (!opening || connected) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, [opening, connected]);

  const code = codeFrom(typed);
  return (
    <main className="door">
      <div className="door-brand">
        <Brand large />
        <p>
          Train individually. <span>Progress together.</span>
        </p>
      </div>
      {opening ? (
        <p className="door-opening" role="status">
          {slow ? "Waiting for a connection" : "Opening"}
          <i aria-hidden="true" />
        </p>
      ) : (
        <form
          className="door-card"
          onSubmit={(event) => {
            event.preventDefault();
            if (code.length < MIN_CODE) setProblem("The family code has 12 letters and numbers.");
            else void join(code);
          }}
        >
          <label htmlFor="code">Family code</label>
          <input
            id="code"
            name="code"
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
              setProblem(null);
            }}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? "code-problem" : "code-help"}
          />
          {problem ? (
            <p id="code-problem" className="form-problem" role="alert">
              {problem}
            </p>
          ) : (
            <p id="code-help" className="door-help">
              It is in the family link. You can paste the whole link.
            </p>
          )}
          <Button type="submit">Continue</Button>
        </form>
      )}
    </main>
  );
}
