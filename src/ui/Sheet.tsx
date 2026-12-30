import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { closeSheet } from "../lib/router";

interface SheetProps {
  title: string;
  children: ReactNode;
  /** The sheet's main action: always in view, however long the sheet. */
  foot?: ReactNode;
  tall?: boolean;
}

/** A sheet from the foot of the phone, or a dialog on a wider screen. The browser's own modal does the focus work. */
export function Sheet({ title, children, foot, tall = false }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  // On opening, and when the same sheet moves on to its next step.
  useLayoutEffect(() => heading.current?.focus(), [title]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      data-tall={tall || undefined}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        closeSheet();
      }}
      onClick={(event) => {
        if (event.target === ref.current) closeSheet();
      }}
    >
      <div className="sheet-frame">
        <header className="sheet-head">
          <h2 id={id} ref={heading} tabIndex={-1}>
            {title}
          </h2>
          <button type="button" className="icon-button" onClick={closeSheet} aria-label="Close">
            <X size={24} aria-hidden="true" />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
        {foot && <footer className="sheet-foot">{foot}</footer>}
      </div>
    </dialog>
  );
}
