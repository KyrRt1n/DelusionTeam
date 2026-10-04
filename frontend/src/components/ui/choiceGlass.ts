import type { GlassCorners } from "./glassVelocity.js";
import { playMotion } from "./motion.js";

const movingChoices = new WeakMap<HTMLElement, Animation>();

export function cancelChoiceMotion(highlight: HTMLElement) {
  movingChoices.delete(highlight);
  highlight.removeAttribute("data-choice-moving");
  highlight.getAnimations().forEach((animation) => animation.cancel());
}

export function playChoiceMotion(highlight: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) {
  cancelChoiceMotion(highlight);
  const animation = playMotion(highlight, frames, options);
  if (!animation) return;
  movingChoices.set(highlight, animation);
  highlight.setAttribute("data-choice-moving", "");
  void animation.finished.catch(() => undefined).then(() => {
    // An interrupted spring must not turn off a newer spring's optics.
    if (movingChoices.get(highlight) !== animation) return;
    movingChoices.delete(highlight);
    highlight.removeAttribute("data-choice-moving");
  });
}

type ChoiceOrigin = { dx: number; dy: number; scaleX: number; scaleY: number; width: number; height: number; filter: string; landFromExpanded?: boolean };

export const choiceSpringDuration = 720;

export function choiceSpringFrames({ dx, dy, scaleX, scaleY, width, height, filter, landFromExpanded = false }: ChoiceOrigin): Keyframe[] {
  const distance = Math.hypot(dx, dy);
  const frames: Keyframe[] = Array.from({ length: 25 }, (_, index) => {
    const t = index / 24;
    // Damped spring, with bounded overshoot even across a large card/grid.
    const response = index === 24 ? 0 : Math.exp(-7.5 * t) * (Math.cos(10 * t) + 0.75 * Math.sin(10 * t));
    const position = response < 0 ? response * Math.min(1, 40 / (distance || 1)) : response;
    // Finish the size morph at arrival, then use a small inward recoil to settle.
    const size = Math.max(response, 0);
    // Clicks expand equally on each edge; release already starts with the held margin.
    const landing = !landFromExpanded && t < 0.64 ? 12 * Math.sin(Math.PI * t / 0.64) ** 2 : 0;
    const recoil = t > 0.64 && index !== 24 ? -0.8 * Math.sin(Math.PI * (t - 0.64) / 0.36) * Math.exp(-3 * (t - 0.64)) : 0;
    const sx = 1 + (scaleX - 1) * size + (landing + recoil) / Math.max(width, 1);
    const sy = 1 + (scaleY - 1) * size + (landing + recoil) / Math.max(height, 1);
    return { transform: `translate(${dx * position}px, ${dy * position}px) scale(${sx}, ${sy})`, offset: t };
  });
  frames[0] = { ...frames[0], filter };
  frames[24] = { ...frames[24], filter: "none" };
  // Independent filter frames keep sharpening at 200 ms while the spring settles.
  frames.push({ filter: "blur(4.5px)", offset: 0.08 }, { filter: "none", offset: 200 / choiceSpringDuration });
  return frames.sort((a, b) => Number(a.offset) - Number(b.offset));
}

export function choiceRefractionMap(width: number, height: number, radius: number, corners?: GlassCorners, pull?: { x: number; y: number }) {
  // Bound raster work for large cards; SVG stretches the map to the actual size.
  const ratio = Math.min(1, 640 / Math.max(width, height, 1));
  const w = Math.max(1, Math.ceil(width * ratio));
  const h = Math.max(1, Math.ceil(height * ratio));
  const radii = (corners ?? [radius, radius, radius, radius]).map((value) => Math.max(1, Math.min(value * ratio, w / 2, h / 2)));
  const strained = pull && (pull.x !== 0 || pull.y !== 0);
  const band = Math.max(1, Math.min((strained ? 36 : 14) * ratio, h * (strained ? 0.45 : 0.24)));
  const pixels = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const px = x + 0.5 - w / 2;
      const py = y + 0.5 - h / 2;
      const r = radii[py < 0 ? px < 0 ? 0 : 1 : px < 0 ? 3 : 2]!;
      const qx = Math.abs(px) - (w / 2 - r);
      const qy = Math.abs(py) - (h / 2 - r);
      const ox = Math.max(qx, 0);
      const oy = Math.max(qy, 0);
      const length = Math.hypot(ox, oy);
      const depth = r - (length + Math.min(Math.max(qx, qy), 0));
      const bend = depth > 0 && depth < band ? Math.sin(Math.PI * depth / band) : 0;
      const nx = length ? ox / length * Math.sign(px) : qx > qy ? Math.sign(px) : 0;
      const ny = length ? oy / length * Math.sign(py) : qx > qy ? 0 : Math.sign(py);
      const index = (y * w + x) * 4;
      // A convex rim samples inward, magnifying the backdrop without bending the centre.
      // Strain bends the body towards the stretched side, not just the bevel.
      const u = (x + 0.5) / w;
      const v = (y + 0.5) / h;
      const bodyX = depth > 0 && pull ? pull.x * 58 * (pull.x > 0 ? u : 1 - u) ** 1.8 * Math.sin(Math.PI * v) : 0;
      const bodyY = depth > 0 && pull ? pull.y * 58 * (pull.y > 0 ? v : 1 - v) ** 1.8 * Math.sin(Math.PI * u) : 0;
      pixels[index] = 128 - nx * bend * 110 - bodyX;
      pixels[index + 1] = 128 - ny * bend * 110 - bodyY;
      pixels[index + 2] = 128;
      pixels[index + 3] = 255;
    }
  }
  return { width: w, height: h, pixels };
}
