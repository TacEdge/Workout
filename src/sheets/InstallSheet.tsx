import { EllipsisVertical, Share, SquarePlus } from "lucide-react";
import { useInstall } from "../lib/install";
import { closeSheet } from "../lib/router";
import { Button } from "../ui/parts";
import { Sheet } from "../ui/Sheet";

/** Two taps the phone's owner has to make: shown with the same symbols the phone uses. */
export function InstallSheet() {
  const way = useInstall();
  return (
    <Sheet title="Add to home screen" foot={<Button onClick={closeSheet}>Done</Button>}>
      <ol className="steps">
        {way === "iphone" ? (
          <>
            <li>
              <Share size={26} aria-hidden="true" />
              <span>
                Tap <b>Share</b> in the browser bar
              </span>
            </li>
            <li>
              <SquarePlus size={26} aria-hidden="true" />
              <span>
                Tap <b>Add to Home Screen</b>, then <b>Add</b>
              </span>
            </li>
          </>
        ) : (
          <>
            <li>
              <EllipsisVertical size={26} aria-hidden="true" />
              <span>
                Open the browser’s <b>menu</b>
              </span>
            </li>
            <li>
              <SquarePlus size={26} aria-hidden="true" />
              <span>
                Tap <b>Add to home screen</b> or <b>Install</b>
              </span>
            </li>
          </>
        )}
      </ol>
    </Sheet>
  );
}
