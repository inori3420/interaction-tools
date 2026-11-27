import type { Bezier } from "../motion/motion-easing";

const SVG_NS = "http://www.w3.org/2000/svg";
const SIZE = 240;
const PAD = 24;
// Visible y range lets handles overshoot (back / anticipation curves).
const Y_MIN = -0.5;
const Y_MAX = 1.5;
const INNER = SIZE - PAD * 2;

const toX = (x: number) => PAD + x * INNER;
const toY = (y: number) => PAD + ((Y_MAX - y) / (Y_MAX - Y_MIN)) * INNER;
const fromX = (px: number) => Math.min(1, Math.max(0, (px - PAD) / INNER));
const fromY = (py: number) => Math.min(Y_MAX, Math.max(Y_MIN, Y_MAX - ((py - PAD) / INNER) * (Y_MAX - Y_MIN)));

function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

/** Draggable cubic-bezier editor. Calls `onChange` while dragging. */
export function createBezierEditor(
  host: HTMLElement,
  initial: Bezier,
  onChange: (value: Bezier) => void,
): { set: (value: Bezier) => void } {
  let value: Bezier = initial;
  const svg = el("svg", { class: "bezier", viewBox: `0 0 ${SIZE} ${SIZE}` });
  svg.append(
    el("rect", { class: "bezier-box", height: toY(0) - toY(1), width: INNER, x: PAD, y: toY(1) }),
    el("line", { class: "bezier-diag", x1: toX(0), x2: toX(1), y1: toY(0), y2: toY(1) }),
  );
  const arm1 = el("line", { class: "bezier-arm" });
  const arm2 = el("line", { class: "bezier-arm" });
  const curve = el("path", { class: "bezier-curve" });
  const handle1 = el("circle", { class: "bezier-handle", r: 7 });
  const handle2 = el("circle", { class: "bezier-handle", r: 7 });
  svg.append(arm1, arm2, curve, handle1, handle2);
  host.append(svg);

  function render() {
    const [x1, y1, x2, y2] = value;
    arm1.setAttribute("x1", String(toX(0)));
    arm1.setAttribute("y1", String(toY(0)));
    arm1.setAttribute("x2", String(toX(x1)));
    arm1.setAttribute("y2", String(toY(y1)));
    arm2.setAttribute("x1", String(toX(1)));
    arm2.setAttribute("y1", String(toY(1)));
    arm2.setAttribute("x2", String(toX(x2)));
    arm2.setAttribute("y2", String(toY(y2)));
    curve.setAttribute(
      "d",
      `M${toX(0)},${toY(0)} C${toX(x1)},${toY(y1)} ${toX(x2)},${toY(y2)} ${toX(1)},${toY(1)}`,
    );
    handle1.setAttribute("cx", String(toX(x1)));
    handle1.setAttribute("cy", String(toY(y1)));
    handle2.setAttribute("cx", String(toX(x2)));
    handle2.setAttribute("cy", String(toY(y2)));
  }

  function drag(handle: SVGCircleElement, index: 0 | 1) {
    handle.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
      const move = (moveEvent: PointerEvent) => {
        const box = svg.getBoundingClientRect();
        const px = ((moveEvent.clientX - box.left) / box.width) * SIZE;
        const py = ((moveEvent.clientY - box.top) / box.height) * SIZE;
        const x = Math.round(fromX(px) * 100) / 100;
        const y = Math.round(fromY(py) * 100) / 100;
        const next = [...value] as [number, number, number, number];
        next[index * 2] = x;
        next[index * 2 + 1] = y;
        value = next;
        render();
        onChange(value);
      };
      const up = () => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", up);
      };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", up);
    });
  }
  drag(handle1, 0);
  drag(handle2, 1);
  render();

  return {
    set(next) {
      value = next;
      render();
    },
  };
}
