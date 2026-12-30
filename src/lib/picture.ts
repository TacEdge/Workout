import { MAX_PICTURE_BYTES, PICTURE_SIDE } from "../../shared/picture";

/** Turning whatever a phone's camera or photo library gives into a small square picture. */

export const MAX_ZOOM = 4;
/** Longest side while it is being lined up: plenty for a sharp face, light enough for an old phone. */
const WORKING_SIDE = 1600;
const LARGEST_FILE = 60_000_000;
const CREAM = "#F7F5EC";

export interface Size {
  width: number;
  height: number;
}
/** What the circle shows: the middle of it, in the picture's own pixels, and how far in it is. */
export interface Crop {
  x: number;
  y: number;
  zoom: number;
}
/** One finger, or the middle of two and how far apart they are. */
export interface Grip {
  x: number;
  y: number;
  spread: number;
}

/** Said to the person as it stands. */
export class PictureProblem extends Error {}

const between = (low: number, value: number, high: number): number => Math.min(high, Math.max(low, value));
const sideOf = ({ width, height }: Size, zoom: number): number => Math.min(width, height) / zoom;

/** The nearest place that leaves no gap at the edge. */
export const within = (size: Size, crop: Crop): Crop => {
  const zoom = between(1, crop.zoom, MAX_ZOOM);
  const half = sideOf(size, zoom) / 2;
  return { zoom, x: between(half, crop.x, size.width - half), y: between(half, crop.y, size.height - half) };
};

/** A tall photo of a person has the face a little above the middle. */
export const firstCrop = (size: Size): Crop => within(size, { x: size.width / 2, y: size.height * 0.42, zoom: 1 });

/** Whatever was under the fingers stays under them, whether they slide or spread. */
export const drag = (size: Size, crop: Crop, stage: number, from: Grip, to: Grip): Crop => {
  const zoom = between(1, crop.zoom * (from.spread > 0 && to.spread > 0 ? to.spread / from.spread : 1), MAX_ZOOM);
  const before = sideOf(size, crop.zoom) / stage;
  const after = sideOf(size, zoom) / stage;
  const middle = stage / 2;
  return within(size, {
    zoom,
    x: crop.x + (from.x - middle) * before - (to.x - middle) * after,
    y: crop.y + (from.y - middle) * before - (to.y - middle) * after,
  });
};

/** What the circle's square shows, drawn to fill a square canvas. */
export const drawCrop = (photo: HTMLCanvasElement, crop: Crop, onto: HTMLCanvasElement): void => {
  const c = onto.getContext("2d");
  if (!c) return;
  const side = sideOf(photo, crop.zoom);
  c.imageSmoothingQuality = "high";
  c.drawImage(photo, crop.x - side / 2, crop.y - side / 2, side, side, 0, 0, onto.width, onto.height);
};

/** Opens a chosen file, the right way up. */
export const openPhoto = async (file: File): Promise<HTMLCanvasElement> => {
  // Some phones do not say what kind of file it is. Whether it opens is the real test.
  if (file.type && !file.type.startsWith("image/")) throw new PictureProblem("That is not a picture. Choose a photo instead.");
  if (file.size > LARGEST_FILE) throw new PictureProblem("That picture is too large. Try another one.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => undefined);
    const { naturalWidth: width, naturalHeight: height } = image;
    const canvas = document.createElement("canvas");
    const c = canvas.getContext("2d");
    if (!width || !height || !c) throw new PictureProblem("That picture could not be opened. Try another one, or take a photo.");
    const scale = Math.min(1, WORKING_SIDE / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    c.fillStyle = CREAM; // behind a drawing with a see-through ground
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.imageSmoothingQuality = "high";
    c.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
};

/** Drawn afresh, so nothing the camera wrote into the file comes with it. */
export const makePicture = async (photo: HTMLCanvasElement, crop: Crop): Promise<ArrayBuffer> => {
  const canvas = document.createElement("canvas");
  canvas.width = PICTURE_SIDE;
  canvas.height = PICTURE_SIDE;
  drawCrop(photo, crop, canvas);
  for (const quality of [0.86, 0.7, 0.5]) {
    const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (jpeg && jpeg.size <= MAX_PICTURE_BYTES) return jpeg.arrayBuffer();
  }
  throw new PictureProblem("That picture could not be used. Try another one.");
};
