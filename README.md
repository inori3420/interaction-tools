# Interaction Tools — motion playground

A small Astro + GSAP playground for building and exporting loopable motion scenes.
Each scene is a GSAP timeline that tweens plain objects, painted with Canvas 2D.

The page gives you:

- a scene picker (scenes grouped by project, re-sortable);
- frame size (ratio presets or custom W × H), duration and FPS;
- easing (GSAP presets or a cubic-bezier editor);
- background color or image;
- playback with scrubbing;
- in-browser PNG and MP4 export (H.264 via [mediabunny](https://mediabunny.dev)).

One example scene is included: **CargoKite gallery**.

## Run

```bash
npm install
npm run dev
```

Open http://localhost:3002.

Type-check with `npm run check`.

## Add a scene

1. Create `src/motion/scenes/<kebab-id>.ts`:

   ```ts
   import { defineMotionScene } from "../define-scene";

   export default defineMotionScene({
     id: "my-scene",
     label: "My scene",
     duration: 4,
     background: "#FFFFFF",
     setup({ gsap, w, h, u, ease }) {
       const dot = { x: 0 };
       const timeline = gsap.timeline().to(dot, { x: 1, duration: 4, ease });
       return {
         timeline,
         draw(context) {
           context.fillStyle = "#111111";
           context.beginPath();
           context.arc(w * (0.2 + 0.6 * dot.x), h / 2, 40 * u, 0, Math.PI * 2);
           context.fill();
         },
       };
     },
   });
   ```

2. Register it in `motionProjects` in `src/motion/scenes/index.ts`.

### Rules

- **Deterministic.** GSAP tweens plain objects and `draw` paints them. Don't use the DOM,
  timers, `Date.now()` or unseeded randomness. The player seeks the paused timeline to
  `progress × duration` for every preview and export frame (`src/motion/motion-player.ts`).
- **Scale with the frame.** Multiply sizes by `u` (short edge / 1000) and take positions
  from `w` / `h`.
- **Loop.** The timeline is stretched to the Duration field, so keep the forward loop
  seamless.
- **Easing.** Use the `ease` you're given for the main movement, so the easing control
  works. Hard-code GSAP eases only for secondary motion.
- **Background.** Set `background: "#RRGGBB"` on the scene. Don't paint a full-frame
  background in `draw`; the app paints the color or image underneath.
- **Images.** Import the file (`import x from "./folder/x.jpg"`) and list it in `assets`.
  It arrives as an `ImageBitmap` in `images`. Use `drawImageCover` for cover-fit.
- **Videos.** Re-encode to H.264 with a short GOP. Then:
  - load them in `preload` with `loadVideo` (`src/motion/video.ts`);
  - in `draw`, call `followVideo` / `parkVideo` for the preview;
  - in the instance's `prepare()`, call `seekVideo` (export awaits it on every frame).

## Credits

- Example images: see `src/motion/scenes/cargokite/CREDITS.md`.
- JetBrains Mono is under the SIL Open Font License (`public/fonts/JetBrainsMono-OFL.txt`).
