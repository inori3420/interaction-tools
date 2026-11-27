import {
  BufferTarget,
  CanvasSource,
  canEncodeVideo,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
} from "mediabunny";

export type FramePainter = (
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  progress: number,
) => void | Promise<void>;

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is not available.");
  return { canvas, context };
}

/**
 * Encode `duration` seconds as H.264 MP4. Frame i is time i / fps, painted at
 * progress (time / loop) mod 1, so a duration that is a whole number of loops is
 * seamless (the end state is not repeated). H.264 needs even dimensions, so odd sizes
 * are rounded up by one pixel.
 */
export async function exportMp4(options: {
  width: number;
  height: number;
  duration: number;
  /** Length of one animation loop in seconds. */
  loop: number;
  fps: number;
  name: string;
  paint: FramePainter;
  onProgress: (fraction: number) => void;
}): Promise<void> {
  const width = options.width + (options.width % 2);
  const height = options.height + (options.height % 2);
  if (!(await canEncodeVideo("avc", { height, width }))) {
    throw new Error(`This browser cannot encode H.264 at ${width}×${height}.`);
  }
  const { canvas, context } = makeCanvas(width, height);
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  const source = new CanvasSource(canvas, { bitrate: QUALITY_HIGH, codec: "avc" });
  output.addVideoTrack(source, { frameRate: options.fps });
  await output.start();

  const frameCount = Math.max(1, Math.round(options.duration * options.fps));
  const progressAt = (time: number) => {
    const loops = time / options.loop;
    return loops - Math.floor(loops);
  };
  for (let frame = 0; frame < frameCount; frame += 1) {
    const time = frame / options.fps;
    context.clearRect(0, 0, width, height);
    await options.paint(context, width, height, progressAt(time));
    await source.add(frame / options.fps, 1 / options.fps);
    options.onProgress((frame + 1) / frameCount);
  }
  await output.finalize();
  const buffer = output.target.buffer;
  if (!buffer) throw new Error("MP4 encoding produced no data.");
  download(new Blob([buffer], { type: "video/mp4" }), `${options.name}-${width}x${height}.mp4`);
}

type FrameOptions = {
  width: number;
  height: number;
  progress: number;
  paint: FramePainter;
};

/** Render the frame at `progress` to a PNG blob. */
export async function renderPng(options: FrameOptions): Promise<Blob> {
  const { canvas, context } = makeCanvas(options.width, options.height);
  await options.paint(context, options.width, options.height, options.progress);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("PNG encoding failed.");
  return blob;
}

/** Export the frame at `progress` as PNG. */
export async function exportPng(options: FrameOptions & { name: string }): Promise<void> {
  download(await renderPng(options), `${options.name}-${options.width}x${options.height}.png`);
}

/**
 * Copy a PNG to the clipboard. The blob is passed as a promise so the clipboard write
 * starts inside the click (Safari rejects writes that begin after an await).
 */
export async function copyPng(blob: Promise<Blob>): Promise<void> {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    throw new Error("This browser cannot copy images to the clipboard.");
  }
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotAllowedError") {
      throw new Error("Clipboard access was blocked. Allow clipboard for this site, or use Export PNG.");
    }
    throw error;
  }
}
