import { tidyCode } from "../../shared/model";
import { isInstalled, isIos } from "./platform";

/**
 * The family link is the app's address with the family code after a "#". A browser never sends that
 * part to a server, so the code stays out of web logs.
 */

const PATTERN = /[#&]join=([^&]+)/;

export const codeInAddress = (): string | null => {
  const match = PATTERN.exec(window.location.hash);
  return match?.[1] ? tidyCode(decodeURIComponent(match[1])) : null;
};

export const inviteLink = (code: string): string => `${window.location.origin}/#join=${tidyCode(code)}`;

/** A pasted link or a typed code, either way. */
export const codeFrom = (typed: string): string => {
  const match = PATTERN.exec(typed);
  return tidyCode(match?.[1] ?? typed);
};

/**
 * An iPhone gives a home-screen app its own memory, separate from Safari's, and opens it at the
 * address that was showing when it was added. So in an iPhone browser the code stays in the address,
 * and the home-screen app can let itself in. Everywhere else it is cleared once used.
 */
export const keepCodeInAddress = isIos && !isInstalled();

export const addressFor = (path: string, code: string | null): string =>
  keepCodeInAddress && code ? `${path}#join=${code}` : path;
