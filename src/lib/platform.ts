/** What this phone is, where that changes what we can offer. */

const ua = navigator.userAgent;

/** iPhone or iPad, whichever browser. An iPad says it is a Mac, but a Mac has no touch screen. */
export const isIos = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
export const isAndroid = /Android/.test(ua);

/** Opened from the home screen rather than in a browser tab. */
export const isInstalled = (): boolean =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const randomKey = (bytes = 32): string =>
  [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Offer a file through the phone's share sheet where there is one, otherwise download it. */
export const giveFile = async (file: File, title: string): Promise<"shared" | "downloaded" | "cancelled"> => {
  if ((isIos || isAndroid) && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      // Some phones refuse a type they said they could share: fall through to a download.
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return "downloaded";
};
