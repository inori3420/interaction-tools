// Video layers for motion scenes. A video can't be seeked synchronously, so scenes
// that draw video frames work in two modes:
// - Preview (`followVideo`, called from `draw`): the element plays on its own and is
//   nudged back when it drifts from the timeline; when the timeline stops (paused or
//   scrubbing) it is seeked to the exact time.
// - Export (`seekVideo`, awaited from the instance's `prepare`): the element is paused
//   and seeked to the exact frame time before every exported frame, so MP4/PNG output is
//   deterministic. While an export runs, `followVideo` leaves the elements alone.
import type { MotionAsset } from "./define-scene";

const assetUrl = (asset: MotionAsset) => (typeof asset === "string" ? asset : asset.src);

/** Load a muted, inline video and resolve once its first frame is decoded. */
export function loadVideo(asset: MotionAsset): Promise<HTMLVideoElement> {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.loop = true;
  video.crossOrigin = "anonymous";
  video.src = assetUrl(asset);
  return new Promise((resolve, reject) => {
    video.addEventListener("loadeddata", () => resolve(video), { once: true });
    video.addEventListener("error", () => reject(new Error(`Video failed to load: ${video.src}`)), { once: true });
    video.load();
  });
}

let exact = false;
const lastTarget = new WeakMap<HTMLVideoElement, { time: number; at: number }>();

/** Export mode on/off. On: `followVideo` is a no-op and frames come from `seekVideo`. */
export function setVideoExactMode(value: boolean): void {
  exact = value;
}

/** Preview: keep `video` near `time` (seconds) with cheap corrections. */
export function followVideo(video: HTMLVideoElement, time: number): void {
  if (exact) return;
  const now = performance.now();
  const previous = lastTarget.get(video);
  lastTarget.set(video, { at: now, time });
  if (video.seeking) return;
  const step = previous ? time - previous.time : 0;
  const advancing = step > 1e-4 && step < 0.5;
  if (advancing) {
    // Match the playback rate to the timeline clock (the Loop field stretches time).
    const rate = Math.min(4, Math.max(0.25, step / Math.max(1e-3, (now - previous!.at) / 1000)));
    video.playbackRate += (rate - video.playbackRate) * 0.1;
    if (video.paused) void video.play().catch(() => undefined);
    if (Math.abs(video.currentTime - time) > 0.25) video.currentTime = time;
  } else {
    if (!video.paused) video.pause();
    if (Math.abs(video.currentTime - time) > 0.02) video.currentTime = time;
  }
}

/** Preview: stop a video that is off screen. */
export function parkVideo(video: HTMLVideoElement): void {
  if (!exact && !video.paused) video.pause();
  lastTarget.delete(video);
}

/** Export: pause and seek to exactly `time`, resolving once that frame can be drawn. */
export async function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
  if (!video.paused) video.pause();
  if (Math.abs(video.currentTime - time) < 1e-4 && !video.seeking) return;
  await new Promise<void>((resolve) => {
    video.addEventListener("seeked", () => resolve(), { once: true });
    video.currentTime = time;
  });
}
