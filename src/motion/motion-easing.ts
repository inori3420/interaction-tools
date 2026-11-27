import { gsap } from "./define-scene";

export const MOTION_EASING_PRESET_CUSTOM = "custom";

/** Preset values are GSAP ease strings; "custom" means the cubic-bezier curve. */
export const MOTION_EASING_PRESETS = [
  { label: "Custom curve", value: MOTION_EASING_PRESET_CUSTOM },
  { label: "Linear", value: "none" },
  { label: "Sine in-out", value: "sine.inOut" },
  { label: "Power1 in-out", value: "power1.inOut" },
  { label: "Power2 out", value: "power2.out" },
  { label: "Power2 in-out", value: "power2.inOut" },
  { label: "Power3 out", value: "power3.out" },
  { label: "Power3 in-out", value: "power3.inOut" },
  { label: "Power4 out", value: "power4.out" },
  { label: "Power4 in-out", value: "power4.inOut" },
  { label: "Expo out", value: "expo.out" },
  { label: "Expo in-out", value: "expo.inOut" },
  { label: "Circ in-out", value: "circ.inOut" },
  { label: "Back out", value: "back.out(1.7)" },
  { label: "Back in-out", value: "back.inOut(1.7)" },
  { label: "Elastic out", value: "elastic.out(1, 0.4)" },
  { label: "Bounce out", value: "bounce.out" },
] as const;

const PRESET_VALUES: ReadonlySet<string> = new Set(MOTION_EASING_PRESETS.map((preset) => preset.value));

/** Cubic-bezier control points [x1, y1, x2, y2], like CSS `cubic-bezier()`. */
export type Bezier = readonly [number, number, number, number];

/** Default curve ≈ GSAP `power3.inOut`. */
export const MOTION_EASING_DEFAULT_BEZIER: Bezier = [0.65, 0, 0.35, 1];

export type MotionEasingInput = Readonly<{ preset: string; bezier: Bezier }>;

export type MotionEasing = Readonly<{
  /** Stable identity of the ease, used to rebuild timelines only on change. */
  key: string;
  ease: (progress: number) => number;
}>;

/** CSS-style cubic-bezier easing: solve x(t) = progress, return y(t). */
export function createBezierEase([x1, y1, x2, y2]: Bezier): (progress: number) => number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;

  return (progress) => {
    if (progress <= 0) return 0;
    if (progress >= 1) return 1;
    let t = progress;
    for (let i = 0; i < 8; i += 1) {
      const error = sampleX(t) - progress;
      if (Math.abs(error) < 1e-6) return sampleY(t);
      const slope = slopeX(t);
      if (Math.abs(slope) < 1e-6) break;
      t -= error / slope;
    }
    // Bisection fallback.
    let lo = 0;
    let hi = 1;
    t = progress;
    for (let i = 0; i < 30; i += 1) {
      const x = sampleX(t);
      if (Math.abs(x - progress) < 1e-6) break;
      if (x < progress) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return sampleY(t);
  };
}

let cached: MotionEasing | null = null;

/** Resolve the active ease: a GSAP preset when selected, otherwise the bezier curve. */
export function resolveMotionEasing(input: MotionEasingInput): MotionEasing {
  const preset = PRESET_VALUES.has(input.preset) ? input.preset : MOTION_EASING_PRESET_CUSTOM;
  if (preset !== MOTION_EASING_PRESET_CUSTOM) {
    const key = `preset:${preset}`;
    if (cached?.key !== key) cached = { ease: gsap.parseEase(preset), key };
    return cached;
  }
  const key = `bezier:${input.bezier.map((value) => value.toFixed(4)).join(",")}`;
  if (cached?.key !== key) cached = { ease: createBezierEase(input.bezier), key };
  return cached;
}
