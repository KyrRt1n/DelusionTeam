import { choiceRefractionMap } from "./choiceGlass.js";
import { elasticGlassGeometry, elasticGlassSpringResponse } from "./elasticGlassGeometry.js";
import type { GlassCorners } from "./glassVelocity.js";

export function glassPullPrism(dx: number, dy: number, width: number, height: number) {
  const geometry = elasticGlassGeometry({ dx, dy, width, height });
  const pressure = (delta: number, scale: number, size: number) => {
    if (![delta, scale, size].every(Number.isFinite) || size <= 0) return 0;
    return Math.sign(delta) * Math.min(1, Math.max(0, (scale - 1) * size / Math.min(12, size * 0.14)));
  };
  const x = pressure(dx, geometry.scaleX, width);
  const y = pressure(dy, geometry.scaleY, height);
  return { x, y, amount: Math.max(Math.abs(x), Math.abs(y)) };
}

let instance = 0;
/** Add actual RGB backdrop sampling without moving foreground or replacing base blur. */
export function installGlassPullPrism(target: HTMLElement) {
  const template = document.querySelector<SVGFilterElement>("[data-pull-prism-template]");
  if (!template) return null;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  Object.assign(svg.style, { position: "absolute", width: "0", height: "0", pointerEvents: "none" });
  svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
  const filter = template.cloneNode(true) as SVGFilterElement;
  filter.removeAttribute("data-pull-prism-template");
  const id = `elastic-prism-${++instance}`;
  filter.setAttribute("id", id);
  const image = filter.querySelector("feImage");
  const channels = filter.querySelectorAll("feDisplacementMap");
  if (!image || channels.length !== 3) return null;
  svg.append(filter); document.body.append(svg);
  const properties = ["backdrop-filter", "-webkit-backdrop-filter"];
  const original = properties.map((name) => target.style.getPropertyValue(name));
  const computed = getComputedStyle(target);
  const base = computed.backdropFilter || computed.getPropertyValue("-webkit-backdrop-filter") || "none";
  let current = { x: 0, y: 0, amount: 0 };
  let key = "";
  let frame: number | null = null;
  let disposed = false;
  const reset = () => {
    properties.forEach((name, i) => original[i] ? target.style.setProperty(name, original[i]!) : target.style.removeProperty(name));
    target.removeAttribute("data-glass-prism");
  };
  const paint = (state: typeof current) => {
    if (disposed) return;
    if (state.amount < 0.01) { reset(); return; }
    const width = target.offsetWidth;
    const height = target.offsetHeight;
    if (!width || !height) return;
    const radii = getComputedStyle(target).borderRadius.split(/\s+/).map(parseFloat);
    const radius = Number.isFinite(radii[0]) ? radii[0]! : 12;
    const corners: GlassCorners = [radius, radii[1] ?? radius, radii[2] ?? radius, radii[3] ?? radii[1] ?? radius];
    const quantize = (v: number) => Math.round(v * 50) / 50;
    const x = quantize(state.x); const y = quantize(state.y);
    const next = `${width},${height},${corners.join(",")},${x},${y}`;
    if (next !== key) {
      const map = choiceRefractionMap(width, height, radius, corners, { x, y });
      const canvas = document.createElement("canvas"); canvas.width = map.width; canvas.height = map.height;
      const context = canvas.getContext("2d");
      if (!context) return;
      const pixels = context.createImageData(map.width, map.height); pixels.data.set(map.pixels);
      context.putImageData(pixels, 0, 0); image.setAttribute("href", canvas.toDataURL());
      [filter, image].forEach((node) => { node.setAttribute("width", String(width)); node.setAttribute("height", String(height)); });
      key = next;
    }
    channels.forEach((channel, i) => channel.setAttribute("scale", String(([32, 22, 12][i] ?? 0) * state.amount)));
    properties.forEach((name) => target.style.setProperty(name, `${base === "none" ? "" : `${base} `}url("#${id}")`));
    target.setAttribute("data-glass-prism", state.amount.toFixed(2));
  };
  const stop = () => { if (frame !== null) cancelAnimationFrame(frame); frame = null; };
  return {
    update(dx: number, dy: number, width: number, height: number) {
      stop(); current = glassPullPrism(dx, dy, width, height); paint(current);
    },
    settle(duration = 420) {
      stop();
      const start = performance.now(); const from = { ...current };
      const tick = (time: number) => {
        frame = null;
        if (disposed) return;
        if (!target.isConnected) { reset(); svg.remove(); disposed = true; return; }
        const t = Math.min(1, Math.max(0, (time - start) / duration));
        const response = Math.max(0, elasticGlassSpringResponse(t));
        paint({ x: from.x * response, y: from.y * response, amount: from.amount * response });
        if (t < 1) frame = requestAnimationFrame(tick);
        else { reset(); svg.remove(); disposed = true; }
      };
      frame = requestAnimationFrame(tick);
    },
    dispose() { stop(); reset(); svg.remove(); disposed = true; },
  };
}

export type GlassPullPrismFactory = typeof installGlassPullPrism;
