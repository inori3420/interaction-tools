// Motion scene contract. A scene builds ONE GSAP timeline that tweens plain
// objects, and a `draw` function that paints those objects with Canvas 2D.
// The player seeks the timeline to the playback progress before every
// draw, so preview and MP4 export produce identical frames.
import { gsap } from "gsap";

/** An image import: a URL string, or Astro's `{ src }` image metadata. */
export type MotionAsset = string | Readonly<{ src: string }>;

export type MotionSetupContext<TAssets extends string = string> = Readonly<{
  gsap: typeof gsap;
  /** Frame width in scene pixels (= canvas width). */
  w: number;
  /** Frame height in scene pixels (= canvas height). */
  h: number;
  /** Short edge / 1000. Multiply sizes by `u` so scenes scale with any ratio/size. */
  u: number;
  /** Decoded images for every key in the scene's `assets`. */
  images: Readonly<Record<TAssets, ImageBitmap>>;
  /**
   * The user-editable easing (panel → Easing), usable as a GSAP `ease`.
   * Use it for the scene's primary movement so the panel curve drives the feel.
   */
  ease: (progress: number) => number;
}>;

export type MotionSceneInstance = Readonly<{
  /** The scene's single timeline. It is paused and seeked by the player. */
  timeline: gsap.core.Timeline;
  /** Paint the current tweened state. Origin is the frame's top-left corner. */
  draw: (context: CanvasRenderingContext2D) => void;
  /**
   * Optional async step awaited before each exported frame, after the timeline is seeked
   * (e.g. seek video elements to the exact frame time). Preview never awaits it.
   */
  prepare?: () => Promise<void>;
}>;

export type MotionScene<TAssets extends string = string> = Readonly<{
  /** Stable kebab-case id; stored in settings, so do not rename casually. */
  id: string;
  /** Short label shown in the Scene picker. */
  label: string;
  /** Natural length in seconds (1–60). Selecting the scene sets the timeline to it. */
  duration: number;
  /**
   * Background color (#RRGGBB). Selecting the scene sets the app background color;
   * the scene itself never paints a background.
   */
  background?: string;
  /** Optional aspect ratio ("16:9", "9:16", "1:1", "4:5", "4:3", "3:4") applied when selected. */
  ratio?: string;
  /** Image imports (`import x from "./a.png"`), preloaded before the scene is built. */
  assets?: Readonly<Record<TAssets, MotionAsset>>;
  /**
   * CSS font shorthands the scene draws with (e.g. `400 100px "Helvetica Now Display"`).
   * Loaded before the first frame and before export so canvas text never falls back.
   */
  fonts?: readonly string[];
  /**
   * Extra async loading (e.g. 3D models, HDRIs) awaited with the assets, before
   * the scene is built and before export. Keep the result in module scope.
   */
  preload?: () => Promise<void>;
  setup: (context: MotionSetupContext<TAssets>) => MotionSceneInstance;
}>;

export function defineMotionScene<TAssets extends string = never>(
  scene: MotionScene<TAssets>,
): MotionScene {
  return scene as unknown as MotionScene;
}

/** Draw `image` into the rect like CSS `object-fit: cover`. */
export function drawImageCover(
  context: CanvasRenderingContext2D,
  image: ImageBitmap,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  const scale = Math.max(width / image.width, height / image.height);
  const sw = width / scale;
  const sh = height / scale;
  context.drawImage(
    image,
    (image.width - sw) / 2,
    (image.height - sh) / 2,
    sw,
    sh,
    x,
    y,
    width,
    height,
  );
}

export { gsap };
