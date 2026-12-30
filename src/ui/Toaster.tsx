import { useEffect, useRef } from "react";
import { Check, CircleAlert, Hand, Info } from "lucide-react";
import { Leaves } from "./Leaves";
import { dismissToast, useToast } from "./toast";

/** What just happened, in a line. A popover, so it shows above an open sheet too. */
export function Toaster() {
  const toast = useToast();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof element.showPopover !== "function") return;
    if (toast) {
      if (element.matches(":popover-open")) element.hidePopover();
      element.showPopover();
    } else if (element.matches(":popover-open")) element.hidePopover();
  }, [toast]);

  return (
    <div ref={ref} className="toaster" popover="manual" data-open={toast ? true : undefined} role="status" aria-live="polite">
      {toast && (
        <button key={toast.id} type="button" className="toast" data-tone={toast.tone} onClick={dismissToast}>
          <span className="toast-icon">
            {(toast.tone === "saved" || toast.tone === "five") && <Leaves count={14} />}
            {toast.tone === "saved" ? (
              <Check size={22} aria-hidden="true" />
            ) : toast.tone === "five" ? (
              <Hand size={22} aria-hidden="true" />
            ) : toast.tone === "problem" ? (
              <CircleAlert size={22} aria-hidden="true" />
            ) : (
              <Info size={22} aria-hidden="true" />
            )}
          </span>
          <span>
            <b>{toast.title}</b>
            {toast.detail && <span>{toast.detail}</span>}
          </span>
        </button>
      )}
    </div>
  );
}
