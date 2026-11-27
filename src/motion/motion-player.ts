import { gsap, type MotionScene, type MotionSceneInstance } from "./define-scene";
import { resolveMotionEasing, type MotionEasingInput } from "./motion-easing";
import { motionScenes } from "./scenes";
import { setVideoExactMode } from "./video";

export function findMotionScene(id: unknown): MotionScene | undefined {
  return motionScenes.find((scene) => scene.id === id) ?? motionScenes[0];
}

// ---------- assets ----------

type LoadedImages = Readonly<Record<string, ImageBitmap>>;
const loadedImages = new Map<string, LoadedImages>();
const pendingImages = new Map<string, Promise<LoadedImages>>();

/** Asset imports are URL strings in plain Vite and `{ src }` objects under Astro. */
function assetUrl(asset: unknown): string {
  return typeof asset === "string" ? asset : String((asset as { src?: unknown }).src);
}

async function loadImage(asset: unknown): Promise<ImageBitmap> {
  const url = assetUrl(asset);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Motion asset failed to load: ${url} (${response.status})`);
  return createImageBitmap(await response.blob());
}

/** Resolve once every asset of the scene is decoded. Cached per scene. */
export function loadMotionAssets(sceneId: unknown): Promise<void> {
  const scene = findMotionScene(sceneId);
  if (!scene || loadedImages.has(scene.id)) return Promise.resolve();
  let pending = pendingImages.get(scene.id);
  if (!pending) {
    const entries = Object.entries(scene.assets ?? {});
    const fonts = Promise.all((scene.fonts ?? []).map((font) => document.fonts.load(font)));
    pending = Promise.all([
      Promise.all(entries.map(async ([key, url]) => [key, await loadImage(url)] as const)),
      fonts,
      scene.preload?.(),
    ])
      .then(([pairs]) => {
        const images = Object.freeze(Object.fromEntries(pairs));
        loadedImages.set(scene.id, images);
        return images;
      })
      .finally(() => pendingImages.delete(scene.id));
    pendingImages.set(scene.id, pending);
  }
  return pending.then(() => undefined);
}

// ---------- instances ----------

// One built instance per scene and frame size, rebuilt when the easing changes:
// the timeline must be identical for every frame of a preview or export.
const instances = new Map<string, Readonly<{ easingKey: string; instance: MotionSceneInstance }>>();

function getInstance(scene: MotionScene, width: number, height: number, easing: MotionEasingInput) {
  const images = loadedImages.get(scene.id);
  if (!images) return null;
  const resolved = resolveMotionEasing(easing);
  const key = `${scene.id}:${width}x${height}`;
  const existing = instances.get(key);
  if (existing?.easingKey === resolved.key) return existing.instance;
  existing?.instance.timeline.kill();
  const instance = scene.setup({
    ease: resolved.ease,
    gsap,
    h: height,
    images,
    u: Math.min(width, height) / 1000,
    w: width,
  });
  instance.timeline.pause(0);
  instances.set(key, { easingKey: resolved.key, instance });
  return instance;
}

/**
 * Export only: seek the timeline to `progress` and await the scene's `prepare` step
 * (video seeks), so the following `renderMotionFrame` at the same progress is exact.
 * Turns video export mode on; call `endMotionExport` when the export finishes.
 */
export async function prepareMotionFrame(
  sceneId: unknown,
  width: number,
  height: number,
  progress: number,
  easing: MotionEasingInput,
): Promise<void> {
  const scene = findMotionScene(sceneId);
  if (!scene) return;
  const instance = getInstance(scene, width, height, easing);
  if (!instance?.prepare) return;
  setVideoExactMode(true);
  instance.timeline.seek(Math.min(Math.max(progress, 0), 1) * instance.timeline.duration(), false);
  await instance.prepare();
}

/** Back to preview mode after an export (videos follow the preview clock again). */
export function endMotionExport(): void {
  setVideoExactMode(false);
}

/**
 * Draw `sceneId` into a `width × height` context at loop `progress` (0..1).
 * Returns false when the scene's assets are not decoded yet (nothing drawn).
 */
export function renderMotionFrame(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  sceneId: unknown,
  width: number,
  height: number,
  progress: number,
  easing: MotionEasingInput,
): boolean {
  const scene = findMotionScene(sceneId);
  if (!scene) return true;
  const instance = getInstance(scene, width, height, easing);
  if (!instance) return false;
  instance.timeline.seek(Math.min(Math.max(progress, 0), 1) * instance.timeline.duration(), false);
  context.save();
  try {
    context.beginPath();
    context.rect(0, 0, width, height);
    context.clip();
    instance.draw(context as CanvasRenderingContext2D);
  } finally {
    context.restore();
  }
  return true;
}
