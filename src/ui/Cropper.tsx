import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import { MAX_ZOOM, drag, drawCrop, within, type Crop, type Grip } from "../lib/picture";

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const gripOf = (fingers: { x: number; y: number }[]): Grip => {
  const [a, b] = fingers;
  if (!a) return { x: 0, y: 0, spread: 0 };
  return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: Math.hypot(a.x - b.x, a.y - b.y) } : { ...a, spread: 0 };
};

/** The picture under a round window: slide it, pinch it, or use the slider. */
export function Cropper({ photo, crop, onChange }: { photo: HTMLCanvasElement; crop: Crop; onChange: (change: (crop: Crop) => Crop) => void }) {
  const stage = useRef<HTMLCanvasElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  useLayoutEffect(() => {
    if (stage.current) drawCrop(photo, crop, stage.current);
  }, [photo, crop]);

  const at = (event: PointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const down = (event: PointerEvent<HTMLCanvasElement>): void => {
    event.currentTarget.setPointerCapture(event.pointerId);
    fingers.current.set(event.pointerId, at(event));
  };
  const move = (event: PointerEvent<HTMLCanvasElement>): void => {
    if (!fingers.current.has(event.pointerId)) return;
    const width = event.currentTarget.clientWidth;
    const from = gripOf([...fingers.current.values()]);
    fingers.current.set(event.pointerId, at(event));
    const to = gripOf([...fingers.current.values()]);
    onChange((c) => drag(photo, c, width, from, to));
  };
  const up = (event: PointerEvent<HTMLCanvasElement>): void => void fingers.current.delete(event.pointerId);
  const press = (event: KeyboardEvent): void => {
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    const step = Math.min(photo.width, photo.height) / crop.zoom / 20;
    onChange((c) => within(photo, { ...c, x: c.x + arrow[0] * step, y: c.y + arrow[1] * step }));
  };

  return (
    <div className="cropper">
      <div className="cropper-window">
        <canvas
          ref={stage}
          width={720}
          height={720}
          tabIndex={0}
          role="img"
          aria-label="Your picture. The arrow keys move it."
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={press}
        />
      </div>
      <label className="cropper-zoom">
        <ZoomOut size={24} aria-hidden="true" />
        <input
          type="range"
          aria-label="Zoom"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={crop.zoom}
          onChange={(event) => {
            const zoom = Number(event.target.value);
            onChange((c) => within(photo, { ...c, zoom }));
          }}
        />
        <ZoomIn size={24} aria-hidden="true" />
      </label>
    </div>
  );
}
