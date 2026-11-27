import { MOTION_EASING_DEFAULT_BEZIER, type Bezier } from "../motion/motion-easing";
import { motionScenes } from "../motion/scenes";

export const RATIOS = [
  { label: "16:9", value: "16:9" },
  { label: "9:16", value: "9:16" },
  { label: "1:1", value: "1:1" },
  { label: "4:5", value: "4:5" },
  { label: "4:3", value: "4:3" },
  { label: "3:4", value: "3:4" },
  { label: "Custom", value: "custom" },
] as const;

export type AppState = {
  scene: string;
  ratio: string;
  width: number;
  height: number;
  duration: number;
  /** MP4 length in seconds; null = one full loop (`duration`). */
  exportDuration: number | null;
  fps: number;
  easingPreset: string;
  bezier: Bezier;
  background: string;
  /** Background gradient from `background` to `gradientTo`; "none" = solid colour. */
  gradientType: "none" | "linear" | "radial";
  gradientTo: string;
  /** Linear direction in degrees, CSS convention (0 = to top, 90 = to right, 180 = to bottom). */
  gradientAngle: number;
  /** Where the blend starts and ends along the gradient, 0–100 %. */
  gradientStart: number;
  gradientEnd: number;
};

const STORAGE_KEY = "interaction-tools:state:v1";

export function defaultState(): AppState {
  const first = motionScenes[0];
  return {
    background: first?.background ?? "#FCFCFC",
    bezier: MOTION_EASING_DEFAULT_BEZIER,
    duration: first?.duration ?? 3,
    easingPreset: "custom",
    exportDuration: null,
    fps: 30,
    gradientAngle: 180,
    gradientEnd: 100,
    gradientStart: 0,
    gradientTo: "#000000",
    gradientType: "none",
    height: 1080,
    ratio: "16:9",
    scene: first?.id ?? "",
    width: 1920,
  };
}

export function loadState(): AppState {
  const fallback = defaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const saved = JSON.parse(raw) as Partial<AppState>;
    return { ...fallback, ...saved };
  } catch {
    return fallback;
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable: settings just won't persist.
  }
}

/** Width / height for a ratio value, or null for custom. */
export function ratioValue(ratio: string): number | null {
  const match = /^(\d+):(\d+)$/.exec(ratio);
  return match ? Number(match[1]) / Number(match[2]) : null;
}

export const clampSize = (value: number) => Math.min(7680, Math.max(16, Math.round(value) || 16));
