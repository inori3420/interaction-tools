import { defineMotionScene, drawImageCover } from "../define-scene";
import ship01 from "./cargokite/ship-01.jpg";
import ship02 from "./cargokite/ship-02.jpg";
import ship03 from "./cargokite/ship-03.jpg";
import ship04 from "./cargokite/ship-04.jpg";
import ship05 from "./cargokite/ship-05.jpg";
import ship06 from "./cargokite/ship-06.jpg";
import ship07 from "./cargokite/ship-07.jpg";
import ship08 from "./cargokite/ship-08.jpg";
import ship09 from "./cargokite/ship-09.jpg";
import ship10 from "./cargokite/ship-10.jpg";
import ship11 from "./cargokite/ship-11.jpg";
import ship12 from "./cargokite/ship-12.jpg";

// Full ring, clockwise from the lower left; each card overlaps the previous one
// (the last overlaps the first), as in the reference. Sea and port shots alternate.
const RING = [
  "ship01", "ship09", "ship02", "ship03", "ship04", "ship11",
  "ship05", "ship06", "ship08", "ship12", "ship07", "ship10",
] as const;

// Geometry, as fractions of the frame's short edge.
const RING_RADIUS = 0.34; // to card centers
const CARD_WIDTH = RING_RADIUS / 1.22; // card width : ring radius measured from the reference
const CARD_ASPECT = 272 / 374;
const START_ANGLE = (200 * Math.PI) / 180; // first card at the lower left (y points down)

// The ring spins around the center axis; cards are billboards whose angle and
// size never change — only their positions orbit.
const SPIN_IN_FROM = (-90 * Math.PI) / 180; // spin ends at 0 = rest ring
const SPIN_OUT_TO = (90 * Math.PI) / 180;
// Constant idle drift layered on top of the spin for the whole clip, so the ring
// keeps turning gently through the hold instead of stopping dead.
const IDLE_SPEED = (8 * Math.PI) / 180; // radians per second

// Timing (seconds).
const LEAD_IN = 0.25;
const CLIP_DURATION = 0.8;
const STAGGER = 0.08;
const HOLD = 2;
const TOTAL = 6;
const PHASE = STAGGER * (RING.length - 1) + CLIP_DURATION; // 1.68
const REVEAL_END = LEAD_IN + PHASE; // 1.93
const HIDE_START = REVEAL_END + HOLD; // 3.93, hidden by 5.61

export default defineMotionScene({
  assets: { ship01, ship02, ship03, ship04, ship05, ship06, ship07, ship08, ship09, ship10, ship11, ship12 },
  background: "#FCFCFC",
  duration: TOTAL,
  id: "cargokite-gallery",
  label: "CargoKite gallery",
  setup({ gsap, w, h, images, ease }) {
    const shortEdge = Math.min(w, h);
    const radius = RING_RADIUS * shortEdge;
    const cardWidth = CARD_WIDTH * shortEdge;
    const cardHeight = cardWidth * CARD_ASPECT;
    const centerX = w / 2;
    const centerY = h / 2;

    // `reveal` is the clip-path inset progress: 0 = collapsed to the center, 1 = full card.
    const cards = RING.map((image, index) => ({
      angle: START_ANGLE + (index / RING.length) * Math.PI * 2,
      image: images[image],
      reveal: 0,
    }));
    // Clip stagger runs left → right by each card's rest position.
    const leftToRight = [...cards].sort((a, b) => Math.cos(a.angle) - Math.cos(b.angle));
    const ring = { drift: 0, spin: SPIN_IN_FROM };

    const timeline = gsap
      .timeline()
      // idle: linear drift across the whole clip (invisible at the empty start/end, so the loop stays seamless)
      .to(ring, { drift: IDLE_SPEED * TOTAL, duration: TOTAL, ease: "none" }, 0)
      // in: orbit into the rest ring while clipping out from center, left → right
      .to(ring, { duration: PHASE, ease, spin: 0 }, LEAD_IN)
      .to(leftToRight, { duration: CLIP_DURATION, ease, reveal: 1, stagger: STAGGER }, LEAD_IN)
      // out after the 2s hold: keep orbiting while clipping back in to center, left → right
      .to(ring, { duration: PHASE, ease, spin: SPIN_OUT_TO }, HIDE_START)
      .to(leftToRight, { duration: CLIP_DURATION, ease, reveal: 0, stagger: STAGGER }, HIDE_START)
      .set({}, {}, TOTAL);

    return {
      timeline,
      draw(context) {
        for (const card of cards) {
          if (card.reveal <= 0) continue;
          const angle = card.angle + ring.spin + ring.drift;
          const x = centerX + Math.cos(angle) * radius - cardWidth / 2;
          const y = centerY + Math.sin(angle) * radius - cardHeight / 2;
          const clipWidth = cardWidth * card.reveal;
          const clipHeight = cardHeight * card.reveal;
          context.save();
          context.beginPath();
          context.rect(
            x + (cardWidth - clipWidth) / 2,
            y + (cardHeight - clipHeight) / 2,
            clipWidth,
            clipHeight,
          );
          context.clip();
          drawImageCover(context, card.image, x, y, cardWidth, cardHeight);
          context.restore();
        }
      },
    };
  },
});
