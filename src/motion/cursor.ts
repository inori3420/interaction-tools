// Simulated mouse pointer shared by interaction scenes: a macOS-style arrow, or a
// pointing hand while over an interactive element. Both are ~20 path units tall.

const ARROW_PATH = "M0 0 L0 17 L4.2 13 L7 19.5 L9.8 18.3 L7.1 12 L12.6 12 Z";
const HAND_HOTSPOT = { x: 6.4, y: 0 } as const; // index fingertip
const HAND_PARTS = [
  { h: 12.5, r: 1.8, w: 3.6, x: 4.6, y: 0 }, // index finger
  { h: 7, r: 1.6, w: 3.2, x: 8, y: 6.2 }, // middle
  { h: 6.6, r: 1.6, w: 3.2, x: 11, y: 7 }, // ring
  { h: 6, r: 1.5, w: 3, x: 14, y: 8 }, // little
  { h: 9.6, r: 4, w: 12.4, x: 4.6, y: 10.2 }, // palm
  { h: 4.6, r: 2.3, w: 5, x: 0.6, y: 9.6 }, // thumb
] as const;
const HAND_CREASES = [8.1, 11.1, 14.1] as const;

let arrowPath: Path2D | null = null;
let handPath: Path2D | null = null;

function getArrowPath(): Path2D {
  arrowPath ??= new Path2D(ARROW_PATH);
  return arrowPath;
}

function getHandPath(): Path2D {
  if (!handPath) {
    handPath = new Path2D();
    for (const part of HAND_PARTS) handPath.roundRect(part.x, part.y, part.w, part.h, part.r);
  }
  return handPath;
}

/** Draw the pointer with its hotspot at (x, y); `height` is the on-screen height in pixels. */
export function drawPointer(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  kind: "arrow" | "hand",
): void {
  const arrow = getArrowPath();
  const hand = getHandPath();
  const scale = height / 20;
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  context.lineJoin = "round";
  context.lineCap = "round";
  if (kind === "hand") {
    context.translate(-HAND_HOTSPOT.x, -HAND_HOTSPOT.y);
    // Stroke wide first, then fill: only the outer silhouette keeps an outline.
    context.strokeStyle = "#000000";
    context.lineWidth = 2;
    context.stroke(hand);
    context.fillStyle = "#FFFFFF";
    context.fill(hand);
    context.lineWidth = 0.9;
    context.beginPath();
    for (const creaseX of HAND_CREASES) {
      context.moveTo(creaseX, 10.6);
      context.lineTo(creaseX, 13.2);
    }
    context.stroke();
  } else {
    context.lineWidth = 1.4;
    context.fillStyle = "#000000";
    context.strokeStyle = "#FFFFFF";
    context.fill(arrow);
    context.stroke(arrow);
  }
  context.restore();
}

type Point = Readonly<{ x: number; y: number }>;

/**
 * Progress (0..1) along a straight, eased move from `from` to `to` at which the
 * pointer first satisfies `isInside(point) === wantInside`. Used to start hover
 * the instant the pointer crosses an element's edge.
 */
export function edgeCrossing(
  from: Point,
  to: Point,
  ease: (progress: number) => number,
  isInside: (point: Point) => boolean,
  wantInside: boolean,
): number {
  for (let k = 0; k <= 1; k += 0.001) {
    const p = ease(k);
    if (isInside({ x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p }) === wantInside) return k;
  }
  return 1;
}
