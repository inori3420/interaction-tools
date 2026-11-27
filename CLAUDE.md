# Interaction Tools — motion playground (Astro + GSAP)

The user describes a small interaction/motion in chat (often with screenshots); Claude writes a
**motion scene**. The page (`src/pages/index.astro`, `src/app/*`) provides scene picker, size
(ratio presets or free custom W/H), duration/FPS, easing (GSAP preset or cubic-bezier editor),
background color/image, playback, and in-browser PNG/MP4 export (mediabunny, H.264).
The user directs design: keep scenes neutral unless told otherwise.

Reply in Vietnamese; code, comments and docs in English.

Run: `npm run dev` → http://localhost:3002 (launch config `interaction-tools`).

## Adding a scene

Create `src/motion/scenes/<kebab-id>.ts` with `defineMotionScene({ id, label, duration,
background, assets?, setup })` and register it under its client project in `motionProjects`
(`src/motion/scenes/index.ts`). The Scene picker groups scenes by project; users can re-sort
them in the app ("Arrange scenes", saved in localStorage), and new scenes are appended to the
group named like their registry project.
`setup({ gsap, w, h, u, images, ease })` returns `{ timeline, draw(context) }`.

Rules:
- GSAP only tweens plain objects; `draw` paints them with Canvas 2D. No DOM, timers,
  `Date.now()` or unseeded randomness: the player seeks the paused timeline to
  `progress × duration` for every preview and export frame (`src/motion/motion-player.ts`).
- Scale with the frame: sizes × `u` (short edge / 1000), positions from `w` / `h`.
- The timeline is stretched to the Duration field; keep a seamless forward loop.
- Use `ease` for the main movement (user's preset or bezier). Hard-code GSAP eases only for
  secondary motion.
- Set `background: "#RRGGBB"` on the scene (applied when selected). Never paint a full-frame
  background in `draw`; the app paints color/image underneath.
- Images: `import x from "./folder/x.jpg"` and list them in `assets`; they arrive as
  `ImageBitmap` in `images`. Use `drawImageCover` for cover-fit.
- Videos: re-encode to H.264 with short GOP , load them in
  `preload` with `loadVideo` (`src/motion/video.ts`), call `followVideo`/`parkVideo` in `draw`
  for preview, and `seekVideo` in the instance's `prepare()`, which export awaits per frame.
  
- Verify with `npx tsc --noEmit` and the browser preview.
