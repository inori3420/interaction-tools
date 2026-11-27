import { drawImageCover } from "../motion/define-scene";
import { MOTION_EASING_PRESETS, type Bezier } from "../motion/motion-easing";
import {
  endMotionExport,
  findMotionScene,
  loadMotionAssets,
  prepareMotionFrame,
  renderMotionFrame,
} from "../motion/motion-player";
import { motionScenes } from "../motion/scenes";
import { createBezierEditor } from "./bezier-editor";
import { copyPng, exportMp4, exportPng, renderPng } from "./export";
import { createSceneArranger } from "./scene-arranger";
import { clearOrder, defaultOrder, loadOrder, saveOrder, type SceneGroup } from "./scene-order";
import { type AppState, clampSize, loadState, RATIOS, ratioValue, saveState } from "./state";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const canvas = $<HTMLCanvasElement>("preview");
const context = canvas.getContext("2d")!;
const sceneSelect = $<HTMLSelectElement>("scene");
const ratioSelect = $<HTMLSelectElement>("ratio");
const widthInput = $<HTMLInputElement>("width");
const heightInput = $<HTMLInputElement>("height");
const durationInput = $<HTMLInputElement>("duration");
const fpsSelect = $<HTMLSelectElement>("fps");
const exportDurationInput = $<HTMLInputElement>("export-duration");
const exportHint = $<HTMLParagraphElement>("export-hint");
const presetSelect = $<HTMLSelectElement>("easing-preset");
const bezierPanel = $<HTMLDivElement>("bezier-panel");
const bezierInput = $<HTMLInputElement>("bezier-value");
const backgroundInput = $<HTMLInputElement>("background");
const backgroundText = $<HTMLInputElement>("background-text");
const backgroundImageInput = $<HTMLInputElement>("background-image");
const gradientTypeSelect = $<HTMLSelectElement>("gradient-type");
const gradientPanel = $<HTMLDivElement>("gradient-panel");
const gradientToInput = $<HTMLInputElement>("gradient-to");
const gradientToText = $<HTMLInputElement>("gradient-to-text");
const gradientAngleLabel = $<HTMLLabelElement>("gradient-angle-label");
const gradientAngleInput = $<HTMLInputElement>("gradient-angle");
const gradientStartInput = $<HTMLInputElement>("gradient-start");
const gradientEndInput = $<HTMLInputElement>("gradient-end");
const backgroundImageClear = $<HTMLButtonElement>("background-image-clear");
const playButton = $<HTMLButtonElement>("play");
const scrubber = $<HTMLInputElement>("scrubber");
const timeLabel = $<HTMLSpanElement>("time");
const sizeLabel = $<HTMLSpanElement>("size-label");
const exportMp4Button = $<HTMLButtonElement>("export-mp4");
const exportPngButton = $<HTMLButtonElement>("export-png");
const copyPngButton = $<HTMLButtonElement>("copy-png");
const status = $<HTMLParagraphElement>("status");

const state = loadState();
if (!motionScenes.some((scene) => scene.id === state.scene)) state.scene = motionScenes[0]?.id ?? "";
let backgroundImage: ImageBitmap | null = null;
let playing = true;
let time = 0; // seconds into the loop
let exporting = false;

// ---------- painting ----------

/** Solid colour, or a CSS-like linear/radial gradient from `background` to `gradientTo`. */
function backgroundFill(target: CanvasRenderingContext2D, width: number, height: number): string | CanvasGradient {
  if (state.gradientType === "none") return state.background;
  let gradient: CanvasGradient;
  if (state.gradientType === "linear") {
    // CSS gradient line: through the centre, long enough that the corners hit 0 % / 100 %.
    const angle = (state.gradientAngle * Math.PI) / 180;
    const dx = Math.sin(angle);
    const dy = -Math.cos(angle);
    const half = (Math.abs(width * dx) + Math.abs(height * dy)) / 2;
    gradient = target.createLinearGradient(
      width / 2 - dx * half, height / 2 - dy * half,
      width / 2 + dx * half, height / 2 + dy * half,
    );
  } else {
    // Centre to farthest corner.
    gradient = target.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.hypot(width, height) / 2);
  }
  const start = Math.min(state.gradientStart, state.gradientEnd) / 100;
  const end = Math.max(state.gradientStart, state.gradientEnd) / 100;
  gradient.addColorStop(start, state.background);
  gradient.addColorStop(end, state.gradientTo);
  return gradient;
}

function paint(target: CanvasRenderingContext2D, width: number, height: number, progress: number): void {
  target.fillStyle = backgroundFill(target, width, height);
  target.fillRect(0, 0, width, height);
  if (backgroundImage) drawImageCover(target, backgroundImage, 0, 0, width, height);
  renderMotionFrame(target, state.scene, width, height, progress, {
    bezier: state.bezier,
    preset: state.easingPreset,
  });
}

/** Export painter: awaits the scene's async prepare step (video seeks) before painting. */
async function paintExact(target: CanvasRenderingContext2D, width: number, height: number, progress: number): Promise<void> {
  await prepareMotionFrame(state.scene, width, height, progress, {
    bezier: state.bezier,
    preset: state.easingPreset,
  });
  paint(target, width, height, progress);
}

// ---------- controls ----------

const option = (value: string, label: string) => new Option(label, value);

// Scene picker groups: the user's saved order (Arrange scenes), else the registry's.
let sceneOrder = loadOrder();

function renderSceneSelect(): void {
  sceneSelect.replaceChildren();
  for (const group of sceneOrder) {
    if (group.scenes.length === 0) continue;
    const optgroup = document.createElement("optgroup");
    optgroup.label = group.name;
    for (const id of group.scenes) optgroup.append(option(id, findMotionScene(id)?.label ?? id));
    sceneSelect.append(optgroup);
  }
  sceneSelect.value = state.scene;
}

function setSceneOrder(next: SceneGroup[]): void {
  sceneOrder = next;
  saveOrder(next);
  renderSceneSelect();
  arranger.render();
}

const arrangerPanel = $<HTMLDivElement>("arranger");
const arranger = createSceneArranger(arrangerPanel, {
  current: () => state.scene,
  label: (id) => findMotionScene(id)?.label ?? id,
  onChange: setSceneOrder,
  onSelect: (id) => selectScene(id),
  order: () => sceneOrder,
});
renderSceneSelect();

$<HTMLButtonElement>("arrange-toggle").addEventListener("click", (event) => {
  arrangerPanel.hidden = !arrangerPanel.hidden;
  (event.currentTarget as HTMLButtonElement).textContent = arrangerPanel.hidden ? "Arrange scenes" : "Done";
});
$<HTMLButtonElement>("arranger-add").addEventListener("click", () => {
  setSceneOrder([...sceneOrder, { name: "New group", scenes: [] }]);
  const inputs = arrangerPanel.querySelectorAll<HTMLInputElement>(".arranger-group input");
  inputs[inputs.length - 1]?.select();
});
$<HTMLButtonElement>("arranger-reset").addEventListener("click", () => {
  if (!confirm("Reset scene groups and order to the defaults?")) return;
  clearOrder();
  setSceneOrder(defaultOrder());
});
for (const ratio of RATIOS) ratioSelect.append(option(ratio.value, ratio.label));
for (const preset of MOTION_EASING_PRESETS) presetSelect.append(option(preset.value, preset.label));

const bezierEditor = createBezierEditor($("bezier-editor"), state.bezier, (value) => {
  state.bezier = value;
  syncControls();
});

function syncControls(): void {
  sceneSelect.value = state.scene;
  ratioSelect.value = state.ratio;
  widthInput.value = String(state.width);
  heightInput.value = String(state.height);
  durationInput.value = String(state.duration);
  fpsSelect.value = String(state.fps);
  if (document.activeElement !== exportDurationInput) {
    exportDurationInput.value = state.exportDuration === null ? "" : String(state.exportDuration);
  }
  exportHint.textContent = exportHintText();
  presetSelect.value = state.easingPreset;
  bezierPanel.hidden = state.easingPreset !== "custom";
  if (document.activeElement !== bezierInput) bezierInput.value = state.bezier.join(", ");
  backgroundInput.value = state.background;
  if (document.activeElement !== backgroundText) backgroundText.value = state.background.toUpperCase();
  backgroundImageClear.hidden = !backgroundImage;
  gradientTypeSelect.value = state.gradientType;
  gradientPanel.hidden = state.gradientType === "none";
  gradientAngleLabel.hidden = state.gradientType !== "linear";
  gradientToInput.value = state.gradientTo;
  if (document.activeElement !== gradientToText) gradientToText.value = state.gradientTo.toUpperCase();
  if (document.activeElement !== gradientAngleInput) gradientAngleInput.value = String(state.gradientAngle);
  gradientStartInput.value = String(state.gradientStart);
  gradientEndInput.value = String(state.gradientEnd);
  if (canvas.width !== state.width) canvas.width = state.width;
  if (canvas.height !== state.height) canvas.height = state.height;
  sizeLabel.textContent = `${state.width} × ${state.height}`;
  saveState(state);
}

function exportSeconds(): number {
  return state.exportDuration ?? state.duration;
}

function isWholeLoops(): boolean {
  const loops = exportSeconds() / state.duration;
  return Math.abs(loops - Math.round(loops)) < 1e-6;
}

function exportHintText(): string {
  const loops = exportSeconds() / state.duration;
  if (isWholeLoops()) {
    const count = Math.round(loops);
    return count === 1 ? "One full loop (seamless)." : `${count} full loops (seamless).`;
  }
  return `${loops.toFixed(2)} loops: the clip ends mid-loop, so it won't loop seamlessly.`;
}

function selectScene(id: string): void {
  const scene = findMotionScene(id);
  if (!scene) return;
  state.scene = scene.id;
  state.duration = scene.duration;
  if (scene.background) state.background = scene.background;
  const ratio = scene.ratio ? ratioValue(scene.ratio) : null;
  if (scene.ratio && ratio) {
    state.ratio = scene.ratio;
    state.height = clampSize(state.width / ratio);
  }
  time = 0;
  void loadMotionAssets(scene.id);
  syncControls();
  arranger.render();
}

sceneSelect.addEventListener("change", () => selectScene(sceneSelect.value));

ratioSelect.addEventListener("change", () => {
  state.ratio = ratioSelect.value;
  const ratio = ratioValue(state.ratio);
  if (ratio) state.height = clampSize(state.width / ratio);
  syncControls();
});

widthInput.addEventListener("change", () => {
  state.width = clampSize(Number(widthInput.value));
  const ratio = ratioValue(state.ratio);
  if (ratio) state.height = clampSize(state.width / ratio);
  syncControls();
});

heightInput.addEventListener("change", () => {
  state.height = clampSize(Number(heightInput.value));
  const ratio = ratioValue(state.ratio);
  if (ratio) state.width = clampSize(state.height * ratio);
  syncControls();
});

durationInput.addEventListener("change", () => {
  state.duration = Math.min(600, Math.max(0.5, Number(durationInput.value) || state.duration));
  syncControls();
});

exportDurationInput.addEventListener("change", () => {
  const value = Number(exportDurationInput.value);
  state.exportDuration = exportDurationInput.value.trim() === "" || !(value > 0) ? null : Math.min(600, Math.max(0.5, value));
  exportDurationInput.value = state.exportDuration === null ? "" : String(state.exportDuration);
  syncControls();
});

fpsSelect.addEventListener("change", () => {
  state.fps = Number(fpsSelect.value);
  syncControls();
});

presetSelect.addEventListener("change", () => {
  state.easingPreset = presetSelect.value;
  syncControls();
});

bezierInput.addEventListener("change", () => {
  const parts = bezierInput.value.split(/[\s,]+/).filter(Boolean).map(Number);
  if (parts.length === 4 && parts.every(Number.isFinite)) {
    const [x1, y1, x2, y2] = parts as [number, number, number, number];
    state.bezier = [Math.min(1, Math.max(0, x1)), y1, Math.min(1, Math.max(0, x2)), y2] as Bezier;
    bezierEditor.set(state.bezier);
  }
  bezierInput.value = state.bezier.join(", ");
  syncControls();
});

backgroundInput.addEventListener("input", () => {
  state.background = backgroundInput.value;
  syncControls();
});

backgroundText.addEventListener("change", () => {
  const value = backgroundText.value.trim().replace(/^#?/, "#");
  if (/^#[0-9a-f]{6}$/i.test(value)) state.background = value.toUpperCase();
  backgroundText.value = state.background.toUpperCase();
  syncControls();
});

gradientTypeSelect.addEventListener("change", () => {
  state.gradientType = gradientTypeSelect.value as AppState["gradientType"];
  syncControls();
});

gradientToInput.addEventListener("input", () => {
  state.gradientTo = gradientToInput.value;
  syncControls();
});

gradientToText.addEventListener("change", () => {
  const value = gradientToText.value.trim().replace(/^#?/, "#");
  if (/^#[0-9a-f]{6}$/i.test(value)) state.gradientTo = value.toUpperCase();
  gradientToText.value = state.gradientTo.toUpperCase();
  syncControls();
});

gradientAngleInput.addEventListener("change", () => {
  const value = Number(gradientAngleInput.value);
  if (Number.isFinite(value)) state.gradientAngle = ((value % 360) + 360) % 360;
  gradientAngleInput.value = String(state.gradientAngle);
  syncControls();
});

gradientStartInput.addEventListener("input", () => {
  state.gradientStart = Number(gradientStartInput.value);
  syncControls();
});

gradientEndInput.addEventListener("input", () => {
  state.gradientEnd = Number(gradientEndInput.value);
  syncControls();
});

backgroundImageInput.addEventListener("change", async () => {
  const file = backgroundImageInput.files?.[0];
  if (!file) return;
  backgroundImage = await createImageBitmap(file);
  syncControls();
});

backgroundImageClear.addEventListener("click", () => {
  backgroundImage = null;
  backgroundImageInput.value = "";
  syncControls();
});

// ---------- transport ----------

function setPlaying(next: boolean): void {
  playing = next;
  playButton.textContent = playing ? "Pause" : "Play";
}

playButton.addEventListener("click", () => setPlaying(!playing));
scrubber.addEventListener("input", () => {
  setPlaying(false);
  time = (Number(scrubber.value) / 1000) * state.duration;
});
document.addEventListener("keydown", (event) => {
  const tag = (event.target as HTMLElement | null)?.tagName;
  if (event.code === "Space" && tag !== "INPUT" && tag !== "SELECT" && tag !== "BUTTON") {
    event.preventDefault();
    setPlaying(!playing);
  }
});

let last = performance.now();
function tick(now: number): void {
  const delta = (now - last) / 1000;
  last = now;
  if (playing && !exporting) time = (time + delta) % state.duration;
  time = Math.min(time, state.duration);
  const progress = state.duration > 0 ? (time % state.duration) / state.duration : 0;
  paint(context, canvas.width, canvas.height, progress);
  if (document.activeElement !== scrubber) scrubber.value = String(Math.round(progress * 1000));
  timeLabel.textContent = `${time.toFixed(2)} / ${state.duration.toFixed(2)}s`;
  requestAnimationFrame(tick);
}

// ---------- export ----------

function setExporting(value: boolean): void {
  exporting = value;
  exportMp4Button.disabled = value;
  exportPngButton.disabled = value;
  copyPngButton.disabled = value;
}

async function runExport(kind: "mp4" | "png"): Promise<void> {
  if (exporting) return;
  setExporting(true);
  status.textContent = "Preparing…";
  try {
    await loadMotionAssets(state.scene);
    const common = { height: state.height, name: state.scene, paint: paintExact, width: state.width };
    if (kind === "mp4") {
      await exportMp4({
        ...common,
        duration: exportSeconds(),
        fps: state.fps,
        loop: state.duration,
        onProgress: (fraction) => {
          status.textContent = `Encoding MP4… ${Math.round(fraction * 100)}%`;
        },
      });
    } else {
      await exportPng({ ...common, progress: time / state.duration });
    }
    status.textContent = `Exported ${kind.toUpperCase()}.`;
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : String(error);
  } finally {
    endMotionExport();
    setExporting(false);
  }
}

/** Copy the current frame as PNG at the export size. */
async function runCopy(): Promise<void> {
  if (exporting) return;
  setExporting(true);
  status.textContent = "Copying…";
  const progress = time / state.duration;
  const blob = loadMotionAssets(state.scene).then(() =>
    renderPng({ height: state.height, paint: paintExact, progress, width: state.width }),
  );
  try {
    // Started synchronously in the click so the clipboard keeps the user gesture.
    await copyPng(blob);
    status.textContent = `Copied ${state.width}×${state.height} PNG to clipboard.`;
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : String(error);
  } finally {
    endMotionExport();
    setExporting(false);
  }
}

exportMp4Button.addEventListener("click", () => void runExport("mp4"));
exportPngButton.addEventListener("click", () => void runExport("png"));
copyPngButton.addEventListener("click", () => void runCopy());

// ---------- start ----------

void loadMotionAssets(state.scene);
syncControls();
setPlaying(true);
requestAnimationFrame(tick);
