import { afterEach, describe, expect, it, vi } from "vitest";
import { glassPullPrism, installGlassPullPrism } from "./glassPullPrism.js";
import { choiceRefractionMap } from "./choiceGlass.js";

class Style {
  values = new Map<string, string>(); priorities = new Map<string, string>();
  getPropertyValue(name: string) { return this.values.get(name) ?? ""; }
  getPropertyPriority(name: string) { return this.priorities.get(name) ?? ""; }
  setProperty(name: string, value: string, priority = "") { this.values.set(name, value); this.priorities.set(name, priority); }
  removeProperty(name: string) { this.values.delete(name); this.priorities.delete(name); }
}
class Node {
  style = new Style(); attributes = new Map<string, string>(); children: Node[] = [];
  parent: Node | null = null; isConnected = true; offsetWidth = 240; offsetHeight = 60;
  constructor(public tag = "filter") {}
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  getAttribute(name: string) { return this.attributes.get(name) ?? null; }
  removeAttribute(name: string) { this.attributes.delete(name); }
  append(node: Node) { this.children.push(node); node.parent = this; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((node) => node !== this); this.parent = null; }
  querySelector(tag: string) { return this.children.find((node) => node.tag === tag) ?? null; }
  querySelectorAll(tag: string) { return this.children.filter((node) => node.tag === tag); }
  cloneNode() { const node = new Node(this.tag); node.attributes = new Map(this.attributes); this.children.forEach((child) => node.append(child.cloneNode())); return node; }
}
let dispose = () => {};
afterEach(() => { dispose(); dispose = () => {}; vi.unstubAllGlobals(); });
function fixture(withForeground = false) {
  const body = new Node("body"); const template = new Node();
  template.append(new Node("feImage"));
  for (let i = 0; i < 3; i++) template.append(new Node("feDisplacementMap"));
  const target = new Node("div");
  target.style.setProperty("backdrop-filter", "blur(22px) saturate(1.35)");
  target.style.setProperty("-webkit-backdrop-filter", "blur(22px) saturate(1.35)");
  const foreground = withForeground ? new Node("div") : undefined;
  foreground?.style.setProperty("filter", "brightness(1.1)");
  let time = 0; let frameId = 0; const frames = new Map<number, FrameRequestCallback>();
  vi.stubGlobal("performance", { now: () => time });
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { frames.set(++frameId, cb); return frameId; });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.stubGlobal("getComputedStyle", (node: Node) => ({ backdropFilter: "blur(22px) saturate(1.35)", borderRadius: "18px", filter: node.style.getPropertyValue("filter") || "none" }));
  vi.stubGlobal("document", { body, querySelector: () => template, createElementNS: (_ns: string, tag: string) => new Node(tag),
    createElement: () => ({ width: 0, height: 0, getContext: () => ({ fillRect: vi.fn(), createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: vi.fn() }), toDataURL: () => "data:image/png;base64,AAAA" }),
  });
  const prism = installGlassPullPrism(target as unknown as HTMLElement, foreground as unknown as HTMLElement | undefined)!;
  dispose = prism.dispose;
  const advance = (ms: number) => { time += ms; const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach((cb) => cb(time)); };
  const filter = () => body.children[0]!.children[0]!;
  return { prism, target, foreground, body, filter, advance, pending: () => frames.size };
}

describe("stretch-dependent prism optics", () => {
  it("uses actual bounded elastic extension, with monotonically increasing RGB dispersion", () => {
    const mild = glassPullPrism(15, 0, 812, 48);
    const strong = glassPullPrism(150, 0, 812, 48);
    expect(mild.amount).toBeGreaterThan(0);
    expect(strong.amount).toBeGreaterThan(mild.amount);
    expect(strong.x).toBeCloseTo(glassPullPrism(150, 0, 48, 812).x);
    expect(glassPullPrism(100000, 100000, 30, 30).amount).toBeLessThanOrEqual(1);
    expect(glassPullPrism(0, 0, 100, 100)).toEqual({ x: 0, y: 0, amount: 0 });
    expect(glassPullPrism(NaN, Infinity, 0, -1)).toEqual({ x: 0, y: 0, amount: 0 });
  });

  it("keeps small pulls subtle and reveals noticeable refraction only at strong extension", () => {
    const small = glassPullPrism(15, 0, 240, 60).amount;
    const medium = glassPullPrism(40, 0, 240, 60).amount;
    const strong = glassPullPrism(150, 0, 240, 60).amount;
    const nearLimit = glassPullPrism(300, 0, 240, 60).amount;
    expect(small).toBeGreaterThan(0);
    expect(small).toBeLessThan(0.05);
    expect(medium).toBeGreaterThan(small);
    expect(medium).toBeLessThan(0.2);
    expect(strong).toBeGreaterThan(0.65);
    expect(nearLimit).toBeGreaterThan(0.9);
    expect(nearLimit).toBeLessThanOrEqual(1);
    expect(glassPullPrism(-150, 0, 240, 60).x).toBeCloseTo(-strong);
  });

  it("warps real body samples in the pulled direction and leaves neutral rest unchanged", () => {
    const base = choiceRefractionMap(240, 60, 18);
    const right = choiceRefractionMap(240, 60, 18, undefined, { x: 1, y: 0 });
    const left = choiceRefractionMap(240, 60, 18, undefined, { x: -1, y: 0 });
    const down = choiceRefractionMap(240, 60, 18, undefined, { x: 0, y: 1 });
    const at = (30 * 240 + 120) * 4;
    expect(base.pixels[at]).toBe(128);
    expect(right.pixels[at]).toBeLessThan(120);
    expect(left.pixels[at]).toBeGreaterThan(136);
    expect(down.pixels[at + 1]).toBeLessThan(120);
    expect(choiceRefractionMap(240, 60, 18, undefined, { x: 0, y: 0 }).pixels).toEqual(base.pixels);
    expect(right.pixels.slice(0, 4)).toEqual(base.pixels.slice(0, 4));
    const sampleOffset = (scale: number) => scale * (right.pixels[at]! / 255 - 0.5);
    expect(Math.abs(sampleOffset(32))).toBeGreaterThan(Math.abs(sampleOffset(22)));
    expect(Math.abs(sampleOffset(22))).toBeGreaterThan(Math.abs(sampleOffset(12)));
  });

  it("adds RGB sampling after the original blur/tint and restores both backdrop properties", () => {
    const f = fixture();
    f.prism.update(40, 0, 240, 60);
    expect(f.target.style.getPropertyValue("backdrop-filter")).toMatch(/^blur\(22px\) saturate\(1.35\) url/);
    const mild = f.filter().querySelectorAll("feDisplacementMap").map((node) => Number(node.getAttribute("scale")));
    f.prism.update(200, 0, 240, 60);
    const strong = f.filter().querySelectorAll("feDisplacementMap").map((node) => Number(node.getAttribute("scale")));
    expect(strong[0]).toBeGreaterThan(mild[0]!);
    expect(strong[0]).toBeGreaterThan(strong[1]!);
    expect(strong[1]).toBeGreaterThan(strong[2]!);
    expect(f.filter().querySelector("feImage")?.getAttribute("href")).toContain("data:image/");
    f.prism.dispose();
    expect(f.body.children).toHaveLength(0);
    for (const name of ["backdrop-filter", "-webkit-backdrop-filter"]) expect(f.target.style.getPropertyValue(name)).toBe("blur(22px) saturate(1.35)");
    expect(f.target.getAttribute("data-glass-prism")).toBeNull();
  });

  it("distorts foreground text and icons with the same map, without clipping expanded edges", () => {
    const f = fixture(true);
    f.prism.update(200, -100, 240, 60);
    const filter = f.filter();
    expect(f.foreground?.style.getPropertyValue("filter")).toBe(`brightness(1.1) url("#${filter.getAttribute("id")}")`);
    expect(f.foreground?.getAttribute("data-glass-prism-content")).toBe(f.target.getAttribute("data-glass-prism"));
    expect(f.foreground?.style.getPropertyPriority("filter")).toBe("important");
    expect(filter.getAttribute("x")).toBe("-64");
    expect(filter.getAttribute("width")).toBe("368");
    expect(filter.querySelector("feImage")?.getAttribute("x")).toBe("-64");
    const scales = filter.querySelectorAll("feDisplacementMap").map((node) => Number(node.getAttribute("scale")));
    expect(scales[0]).toBeGreaterThan(17);
    expect(scales[0]).toBeLessThan(22.4);
    f.prism.settle(); f.advance(80);
    expect(Number(f.foreground?.getAttribute("data-glass-prism-content"))).toBeLessThan(1);
    f.advance(420);
    expect(f.foreground?.style.getPropertyValue("filter")).toBe("brightness(1.1)");
    expect(f.foreground?.style.getPropertyPriority("filter")).toBe("");
    expect(f.foreground?.getAttribute("data-glass-prism-content")).toBeNull();
    expect(f.body.children).toHaveLength(0);
  });

  it("spreads strain deeper into the glass while keeping its ordinary optics identical at rest", () => {
    const base = choiceRefractionMap(240, 120, 18);
    const strained = choiceRefractionMap(240, 120, 18, undefined, { x: 0, y: 1 });
    const at = (26 * 240 + 120) * 4;
    expect(base.pixels[at + 1]).toBe(128);
    expect(Math.abs(strained.pixels[at + 1]! - 128)).toBeGreaterThan(50);
    const opposite = (60 * 240 + 48) * 4;
    const sidePull = choiceRefractionMap(240, 120, 18, undefined, { x: 1, y: 0 });
    expect(128 - sidePull.pixels[opposite]!).toBeGreaterThan(2);
    expect(128 - sidePull.pixels[opposite]!).toBeLessThan(5);
    expect(choiceRefractionMap(240, 120, 18, undefined, { x: 0, y: 0 }).pixels).toEqual(base.pixels);
  });

  it("weakens optics with the same spring response and removes its temporary filter", () => {
    const f = fixture();
    f.prism.update(200, 0, 240, 60);
    const before = Number(f.target.getAttribute("data-glass-prism"));
    f.prism.settle(); f.advance(80);
    expect(Number(f.target.getAttribute("data-glass-prism"))).toBeLessThan(before);
    expect(f.pending()).toBe(1);
    f.advance(420);
    expect(f.pending()).toBe(0);
    expect(f.body.children).toHaveLength(0);
    expect(f.target.getAttribute("data-glass-prism")).toBeNull();
  });

  it.each(["dispose", "disconnected"])("cleans settling optics on %s", (reason) => {
    const f = fixture(true);
    f.prism.update(100, -100, 240, 60); f.prism.settle();
    if (reason === "dispose") f.prism.dispose(); else { f.target.isConnected = false; f.advance(16); }
    expect(f.body.children).toHaveLength(0);
    expect(f.pending()).toBe(0);
    expect(f.foreground?.style.getPropertyValue("filter")).toBe("brightness(1.1)");
    expect(f.foreground?.style.getPropertyPriority("filter")).toBe("");
    expect(f.foreground?.getAttribute("data-glass-prism-content")).toBeNull();
    f.advance(420);
    expect(f.target.style.getPropertyValue("backdrop-filter")).toBe("blur(22px) saturate(1.35)");
  });
});
