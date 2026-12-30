/**
 * A profile picture as it is kept: a small square JPEG with nothing in it but the picture. The phone
 * makes it (src/lib/picture.ts) and the server checks it again, with this same reader.
 */

export const PICTURE_SIDE = 320;
export const MAX_PICTURE_BYTES = 120_000;

/** The markers that say how large a JPEG is: baseline, extended and progressive, the kinds every phone reads. */
const SIZES = new Set([0xc0, 0xc1, 0xc2]);
const START = 0xd8;
const END = 0xd9;
const SCAN = 0xda;
const NOTE = 0xfe;
/** Says how the colours are held, so it stays. It has no room for anything else. */
const ADOBE = 0xee;

/**
 * The same picture without what a camera adds to it: when and where it was taken, on which phone, any
 * thumbnail, and anything after its end. Null when it is not a small square JPEG.
 */
export const plainPicture = (bytes: Uint8Array): Uint8Array<ArrayBuffer> | null => {
  if (bytes[0] !== 0xff || bytes[1] !== START) return null;
  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  let sized = false;
  let scanned = false;
  let at = 2;
  while (at + 1 < bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1] ?? 0;
    // Any number of 0xff may stand before a marker.
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === END) {
      if (!sized || !scanned) return null;
      kept.push(bytes.subarray(at, at + 2));
      const out = new Uint8Array(kept.reduce((sum, part) => sum + part.length, 0));
      let to = 0;
      for (const part of kept) {
        out.set(part, to);
        to += part.length;
      }
      return out;
    }
    const length = ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0);
    let next = at + 2 + length;
    if (length < 2 || next > bytes.length) return null;
    if (SIZES.has(marker)) {
      const height = ((bytes[at + 5] ?? 0) << 8) | (bytes[at + 6] ?? 0);
      const width = ((bytes[at + 7] ?? 0) << 8) | (bytes[at + 8] ?? 0);
      if (width !== PICTURE_SIDE || height !== PICTURE_SIDE) return null;
      sized = true;
    }
    if (marker === SCAN) {
      // The picture itself runs on to the next marker. Inside it 0xff is followed by 0, or by a restart mark.
      while (next + 1 < bytes.length && !(bytes[next] === 0xff && bytes[next + 1] !== 0 && ((bytes[next + 1] ?? 0) & 0xf8) !== 0xd0)) next += 1;
      scanned = true;
    }
    const added = marker === NOTE || ((marker & 0xf0) === 0xe0 && marker !== ADOBE);
    if (!added) kept.push(bytes.subarray(at, next));
    at = next;
  }
  return null;
};
