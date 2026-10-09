import { afterEach, describe, expect, it, vi } from "vitest";

import { attachChoiceDrag, choiceAxis, choiceLayoutAxis, closestChoice } from "./choiceDrag.js";

import type { GlassPullPrismFactory } from "./glassPullPrism.js";

type Box = { left: number; top: number; width: number; height: number };
class TestElement extends EventTarget {
  visualScale = 1;
  parentElement: TestElement | null = null;
  children: TestElement[] = [];
  style: Record<string, string> = {};
  attributes = new Map<string, string>();
  classes = new Set<string>();
  classList = { contains: (name: string) => this.classes.has(name) };
  constructor(private box: Box) { super(); }
  get offsetLeft(): number { return this.box.left - (this.parentElement?.box.left ?? 0); }
  get offsetTop(): number { return this.box.top - (this.parentElement?.box.top ?? 0); }
  get offsetWidth(): number { return this.box.width; }
  get offsetHeight(): number { return this.box.height; }
  getBoundingClientRect() {
    const box = { ...this.box, ...Object.fromEntries(Object.entries(this.style).filter(([key]) => ["left", "top", "width", "height"].includes(key)).map(([key, value]) => [key, parseFloat(value)])) };
    return { left: box.left + box.width * (1 - this.visualScale) / 2, top: box.top + box.height * (1 - this.visualScale) / 2, width: box.width * this.visualScale, height: box.height * this.visualScale };
  }
  closest(): TestButton | null { return this instanceof TestButton ? this : this.parentElement?.closest() ?? null; }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  getAttribute(name: string) { return this.attributes.get(name) ?? null; }
  removeAttribute(name: string) { this.attributes.delete(name); }
  hasAttribute(name: string) { return this.attributes.has(name); }
  getAnimations = vi.fn((): Pick<Animation, "cancel">[] => []);
}
class TestButton extends TestElement {
  disabled = false;
  focus = vi.fn();
  capture = new Set<number>();
  setPointerCapture(id: number) { this.capture.add(id); }
  hasPointerCapture(id: number) { return this.capture.has(id); }
  releasePointerCapture(id: number) { this.capture.delete(id); }
}
function event(type: string, properties: Record<string, unknown> = {}) {
  const result = new Event(type, { cancelable: true });
  Object.entries(properties).forEach(([key, value]) => Object.defineProperty(result, key, { value }));
  return result;
}
let cleanup = () => {};
afterEach(() => { cleanup(); cleanup = () => {}; vi.unstubAllGlobals(); });

function fixture(vertical = false, boxes?: [Box, Box, Box], parent?: Box, prismFactory?: GlassPullPrismFactory) {
  const documentTarget = new EventTarget();
  const windowTarget = new EventTarget();
  const media = Object.assign(new EventTarget(), { matches: false });
  const frames = new Map<number, FrameRequestCallback>();
  let frameId = 0;
  let time = 0;
  vi.stubGlobal("document", Object.assign(documentTarget, { querySelector: () => null }));
  vi.stubGlobal("window", Object.assign(windowTarget, { matchMedia: () => media }));
  vi.stubGlobal("performance", { now: () => time });
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { frames.set(++frameId, callback); return frameId; });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.stubGlobal("Element", TestElement);
  vi.stubGlobal("HTMLButtonElement", TestButton);
  vi.stubGlobal("getComputedStyle", (element: TestElement) => ({ visibility: "visible", borderRadius: element.style.borderRadius ?? "12px" }));
  const group = new TestElement(parent ?? { left: 0, top: 0, width: vertical ? 120 : 340, height: vertical ? 240 : 60 });
  const buttonAt = (index: number) => new TestButton(boxes?.[index] ?? { left: vertical ? 10 : 10 + index * 110, top: vertical ? 5 + index * 80 : 5, width: 100, height: 50 });
  const buttons: [TestButton, TestButton, TestButton] = [buttonAt(0), buttonAt(1), buttonAt(2)];
  buttons[0].classes.add("is-selected");
  buttons.forEach((button) => { button.parentElement = group; });
  group.children = buttons;
  const highlight = new TestElement(buttons[0].getBoundingClientRect());
  const commit = vi.fn();
  const restore = vi.fn();
  const optics = vi.fn();
  cleanup = attachChoiceDrag(group as unknown as HTMLElement, highlight as unknown as HTMLElement, commit, restore, optics, prismFactory);
  const send = (type: string, x: number, y: number, properties: Record<string, unknown> = {}) => {
    const target = type === "pointerdown" ? group : documentTarget;
    target.dispatchEvent(event(type, { clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0, pointerType: "mouse", target: buttons[0], ...properties }));
  };
  const advance = (ms: number) => {
    time += ms;
    const callbacks = Array.from(frames.values());
    frames.clear();
    callbacks.forEach((callback) => callback(time));
  };
  const setReducedMotion = (matches: boolean) => { media.matches = matches; media.dispatchEvent(event("change")); };
  return { group, buttons, highlight, commit, restore, optics, send, documentTarget, windowTarget, advance, setReducedMotion, pendingFrames: () => frames.size };
}

describe("single-choice dragging", () => {
  it("increases real optics only on blocked motion, then settles and cleans up", () => {
    const prism = { update: vi.fn(), settle: vi.fn(), dispose: vi.fn() };
    const factory = vi.fn(() => prism);
    const f = fixture(false, undefined, undefined, factory);
    f.send("pointerdown", 50, 30); f.send("pointermove", 80, 30);
    expect(factory).not.toHaveBeenCalled();
    f.send("pointermove", 80, 250);
    expect(factory).toHaveBeenCalledWith(f.highlight);
    expect(prism.update.mock.calls.at(-1)?.[1]).toBeGreaterThan(200);
    f.send("pointerup", 80, 250);
    expect(prism.settle).toHaveBeenCalledOnce();
    f.setReducedMotion(true);
    expect(prism.dispose).toHaveBeenCalledOnce();
    expect(f.commit).not.toHaveBeenCalled();
  });

  it("deforms during a fast held drag, settles when stationary and updates the optical outline", () => {
    const f = fixture();
    f.send("pointerdown", 50, 30);
    f.advance(16);
    f.send("pointermove", 90, 30);
    const corners = f.highlight.style.borderRadius!.split(" ").map(parseFloat);
    expect(corners).toHaveLength(4);
    expect(corners[1]).toBeGreaterThan(corners[0]!);
    expect(f.optics).toHaveBeenLastCalledWith(112, 62, 18, corners);
    expect(f.pendingFrames()).toBe(1);
    f.advance(170);
    expect(f.highlight.style.borderRadius).toBe("18px");
    expect(f.highlight.style.transform).toBe("scale(1, 1)");
    expect(f.pendingFrames()).toBe(0);
    f.send("pointerup", 90, 30);
    expect(f.commit).not.toHaveBeenCalled();
  });

  it.each(["pointercancel", "blur", "resize", "reduced", "detach"])("stops velocity frames on %s", (reason) => {
    const f = fixture();
    f.send("pointerdown", 50, 30);
    f.advance(16);
    f.send("pointermove", 90, 30);
    expect(f.pendingFrames()).toBe(1);
    if (reason === "reduced") f.setReducedMotion(true);
    else if (reason === "detach") cleanup();
    else if (reason === "blur" || reason === "resize") f.windowTarget.dispatchEvent(event(reason));
    else f.send(reason, 90, 30);
    expect(f.pendingFrames()).toBe(0);
    const calls = f.optics.mock.calls.length;
    f.advance(16);
    expect(f.optics).toHaveBeenCalledTimes(calls);
  });

  it("recognizes rows, columns and wrapped grids", () => {
    const a = { left: 0, top: 0, width: 100, height: 50 };
    expect(choiceAxis([a, { ...a, left: 110 }])).toBe("horizontal");
    expect(choiceAxis([a, { ...a, top: 60 }])).toBe("vertical");
    expect(choiceAxis([a, { ...a, left: 110 }, { ...a, top: 60, width: 210 }])).toBe("grid");
  });

  it.each(["vertical", "horizontal"])("keeps %s layout constrained while the selected card's CSS scale shifts its visual edges", (axis) => {
    const vertical = axis === "vertical";
    const boxes = [0, 1, 2].map((index) => ({ left: 330 + (vertical ? 0 : index * 107), top: 385 + (vertical ? index * 107 : 0), width: vertical ? 850 : 96, height: vertical ? 96 : 850 })) as [Box, Box, Box];
    const f = fixture(vertical, boxes, { left: 330, top: 385, width: vertical ? 850 : 310, height: vertical ? 310 : 850 });
    f.buttons[0].visualScale = 0.995;
    // A 2.125px animation shift used to turn either aligned layout into a grid.
    expect(choiceAxis(f.buttons.map((button) => button.getBoundingClientRect()))).toBe("grid");
    expect(choiceLayoutAxis(f.buttons as unknown as HTMLElement[])).toBe(axis);
    const x = vertical ? 755 : 378;
    const y = vertical ? 433 : 810;
    f.send("pointerdown", x, y);
    const anchored = vertical ? f.highlight.style.left : f.highlight.style.top;
    f.send("pointermove", vertical ? x + 500 : x, vertical ? y : y - 500);
    expect(vertical ? f.highlight.style.left : f.highlight.style.top).toBe(anchored);
    expect(f.highlight.style.transform).not.toBe("scale(1, 1)");
    expect(f.group.hasAttribute("data-dragging")).toBe(true);
    f.send("pointercancel", x, y);
    expect(f.commit).not.toHaveBeenCalled();
    expect(f.restore).toHaveBeenCalledOnce();
  });

  it("hits wide grid options and clamps selection to the nearest edge", () => {
    const boxes = [{ left: 0, top: 0, width: 100, height: 50 }, { left: 110, top: 0, width: 100, height: 50 }, { left: 0, top: 60, width: 210, height: 50 }];
    expect(closestChoice(boxes, 5, 80)).toBe(2);
    expect(closestChoice(boxes, 500, 20)).toBe(1);
    expect(closestChoice(boxes, -100, 20)).toBe(0);
    expect(closestChoice([], 0, 0)).toBe(-1);
  });

  it.each(["mouse", "touch", "pen"])("expands every edge immediately on a primary %s press", (pointerType) => {
    const f = fixture();
    const cancel = vi.fn();
    f.highlight.getAnimations.mockReturnValue([{ cancel }]);
    f.send("pointerdown", 50, 30, { pointerType });
    expect(f.highlight.style).toMatchObject({ left: "4px", top: "-1px", width: "112px", height: "62px", borderRadius: "18px", transform: "none", filter: "none" });
    expect(f.optics).toHaveBeenLastCalledWith(112, 62, 18);
    expect(cancel).toHaveBeenCalledOnce();
    expect(f.group.hasAttribute("data-glass-held")).toBe(true);
    expect(f.group.hasAttribute("data-dragging")).toBe(false);
    expect(f.buttons[0].hasAttribute("data-motion-preview")).toBe(true);
    expect(f.buttons[0].hasPointerCapture(1)).toBe(true);
    expect(f.commit).not.toHaveBeenCalled();
  });

  it.each([[812, 48, 196, 132], [196, 132, 812, 48], [400, 120, 36, 24]])("smoothly resizes to an unequal hovered tile before release (%i × %i to %i × %i)", (sourceWidth, sourceHeight, targetWidth, targetHeight) => {
    const source = { left: 110, top: 105, width: sourceWidth, height: sourceHeight };
    const target = { left: 130 + sourceWidth, top: 105, width: targetWidth, height: targetHeight };
    const f = fixture(false, [source, target, { left: 110, top: 285, width: 24, height: 24 }], { left: 100, top: 90, width: sourceWidth + targetWidth + 50, height: 240 });
    f.send("pointerdown", source.left + source.width / 4, source.top + source.height / 2);
    f.send("pointermove", target.left + target.width / 4, target.top + target.height / 2);
    expect(f.highlight.style).toMatchObject({ width: `${sourceWidth + 12}px`, height: `${sourceHeight + 12}px` });
    expect(f.optics).toHaveBeenLastCalledWith(sourceWidth + 12, sourceHeight + 12, 18);
    expect(f.buttons[1].hasAttribute("data-motion-preview")).toBe(true);
    expect(f.buttons[0].hasAttribute("data-motion-preview")).toBe(false);
    expect(f.buttons[0].classList.contains("is-selected")).toBe(true);
    expect(f.buttons[1].classList.contains("is-selected")).toBe(false);
    expect(f.commit).not.toHaveBeenCalled();
    expect(f.restore).not.toHaveBeenCalled();
    f.advance(130);
    expect(f.highlight.style).toMatchObject({ width: `${(sourceWidth + targetWidth) / 2 + 12}px`, height: `${(sourceHeight + targetHeight) / 2 + 12}px` });
    expect(f.optics).toHaveBeenLastCalledWith((sourceWidth + targetWidth) / 2 + 12, (sourceHeight + targetHeight) / 2 + 12, 18);
    f.advance(130);
    expect(f.highlight.style).toMatchObject({ left: `${target.left - 106}px`, top: "9px", width: `${targetWidth + 12}px`, height: `${targetHeight + 12}px` });
    // Re-entering the original tile restores its own expanded dimensions while held.
    f.send("pointermove", source.left + source.width / 4, source.top + source.height / 2);
    f.advance(260);
    expect(f.highlight.style).toMatchObject({ left: "4px", top: "9px", width: `${sourceWidth + 12}px`, height: `${sourceHeight + 12}px` });
    f.send("pointermove", target.left + target.width / 4, target.top + target.height / 2);
    f.advance(260);
    f.send("pointerup", target.left + target.width / 4, target.top + target.height / 2);
    expect(f.commit).toHaveBeenCalledOnce();
    expect(f.commit).toHaveBeenCalledWith(f.buttons[1]);
    expect(f.group.hasAttribute("data-glass-held")).toBe(false);
  });

  it("preserves square corners when adding the held lens margin", () => {
    const f = fixture();
    f.buttons[0].style.borderRadius = "0px";
    f.buttons[1].style.borderRadius = "20px";
    f.send("pointerdown", 50, 30);
    expect(f.highlight.style.borderRadius).toBe("6px");
    f.send("pointermove", 160, 30);
    f.advance(130);
    expect(f.highlight.style.borderRadius).toBe("16px");
    expect(f.optics).toHaveBeenLastCalledWith(112, 62, 16);
    f.advance(130);
    expect(f.highlight.style.borderRadius).toBe("26px");
    expect(f.optics).toHaveBeenLastCalledWith(112, 62, 26);
  });

  it("retargets rapidly crossed sizes from the displayed shape and preserves the pointer anchor", () => {
    const f = fixture(false, [{ left: 10, top: 5, width: 100, height: 50 }, { left: 200, top: 5, width: 400, height: 120 }, { left: 700, top: 5, width: 36, height: 80 }], { left: 0, top: 0, width: 1200, height: 200 });
    f.send("pointerdown", 35, 30);
    f.send("pointermove", 300, 65);
    f.advance(100);
    const visible = f.highlight.getBoundingClientRect();
    expect(visible.width).toBeGreaterThan(112);
    expect(visible.width).toBeLessThan(412);
    f.send("pointermove", 709, 45);
    expect(f.highlight.getBoundingClientRect()).toMatchObject({ width: visible.width, height: visible.height });
    expect(f.pendingFrames()).toBe(1);
    f.advance(130);
    const halfway = f.highlight.getBoundingClientRect();
    expect(halfway.width).toBeCloseTo((visible.width + 48) / 2, 8);
    expect(halfway.height).toBeCloseTo((visible.height + 92) / 2, 8);
    expect(halfway.left + 6 + (halfway.width - 12) / 4).toBeCloseTo(709, 8);
    // The pointer anchor follows the permitted X track; blocked Y stretches the shell.
    expect(halfway.top).toBe(-1);
    expect(f.highlight.style.transform).not.toBe("scale(1, 1)");
    expect(f.optics).toHaveBeenLastCalledWith(halfway.width, halfway.height, 18);
    f.advance(130);
    expect(f.highlight.style).toMatchObject({ left: "694px", top: "-1px", width: "48px", height: "92px" });
    expect(f.pendingFrames()).toBe(0);
    expect(f.commit).not.toHaveBeenCalled();
  });

  it("follows pointer moves without restarting the same target's resize timing", () => {
    const f = fixture(false, [{ left: 10, top: 5, width: 100, height: 50 }, { left: 200, top: 5, width: 400, height: 120 }, { left: 700, top: 5, width: 36, height: 80 }], { left: 0, top: 0, width: 1200, height: 200 });
    f.send("pointerdown", 35, 30);
    f.send("pointermove", 300, 65);
    f.advance(100);
    const width = f.highlight.getBoundingClientRect().width;
    f.send("pointermove", 400, 65);
    expect(f.highlight.getBoundingClientRect().width).toBe(width);
    expect(parseFloat(f.highlight.style.left!) + 6 + (width - 12) / 4).toBeCloseTo(400, 8);
    f.advance(160);
    expect(f.highlight.style.width).toBe("412px");
    expect(f.pendingFrames()).toBe(0);
  });

  it("releases midway from the visible dimensions and stops the held resize before committing", () => {
    const f = fixture(false, [{ left: 10, top: 5, width: 100, height: 50 }, { left: 200, top: 5, width: 400, height: 120 }, { left: 700, top: 5, width: 36, height: 80 }], { left: 0, top: 0, width: 1200, height: 200 });
    f.commit.mockImplementation(() => f.highlight.getBoundingClientRect());
    f.send("pointerdown", 35, 30);
    f.send("pointermove", 300, 65);
    f.advance(130);
    f.send("pointerup", 300, 65);
    expect(f.commit).toHaveBeenCalledWith(f.buttons[1]);
    expect(f.commit.mock.results[0]?.value).toMatchObject({ width: 262, height: 97 });
    expect(f.pendingFrames()).toBe(0);
    const calls = f.optics.mock.calls.length;
    f.advance(400);
    expect(f.optics.mock.calls.length).toBe(calls);
    expect(f.group.hasAttribute("data-glass-held")).toBe(false);
  });

  it.each(["before", "during"])("applies target dimensions immediately when reduced motion is enabled %s resizing", (when) => {
    const f = fixture(false, [{ left: 10, top: 5, width: 100, height: 50 }, { left: 200, top: 5, width: 400, height: 120 }, { left: 700, top: 5, width: 36, height: 80 }], { left: 0, top: 0, width: 1200, height: 200 });
    if (when === "before") f.setReducedMotion(true);
    f.send("pointerdown", 35, 30);
    expect(f.highlight.style.width).toBe("112px");
    f.send("pointermove", 300, 65);
    if (when === "during") { f.advance(130); f.setReducedMotion(true); }
    expect(f.highlight.style).toMatchObject({ left: "194px", top: "-1px", width: "412px", height: "132px" });
    expect(f.optics).toHaveBeenLastCalledWith(412, 132, 18);
    expect(f.pendingFrames()).toBe(0);
  });

  it.each(["pointercancel", "escape", "blur", "resize", "detach"])("stops an unfinished hover resize on %s", (reason) => {
    const f = fixture(false, [{ left: 10, top: 5, width: 100, height: 50 }, { left: 200, top: 5, width: 400, height: 120 }, { left: 700, top: 5, width: 36, height: 80 }], { left: 0, top: 0, width: 1200, height: 200 });
    f.send("pointerdown", 35, 30);
    f.send("pointermove", 300, 65);
    f.advance(65);
    expect(f.pendingFrames()).toBe(1);
    if (reason === "pointercancel") f.send(reason, 300, 65);
    else if (reason === "escape") f.documentTarget.dispatchEvent(event("keydown", { key: "Escape" }));
    else if (reason === "detach") cleanup();
    else f.windowTarget.dispatchEvent(event(reason));
    expect(f.pendingFrames()).toBe(0);
    const calls = f.optics.mock.calls.length;
    f.advance(400);
    expect(f.optics.mock.calls.length).toBe(calls);
    expect(f.restore).toHaveBeenCalledOnce();
    expect(f.commit).not.toHaveBeenCalled();
  });

  it.each([{ isPrimary: false }, { button: 1 }, { button: 2 }])("ignores non-primary presses %j", (properties) => {
    const f = fixture();
    f.send("pointerdown", 50, 30, properties);
    f.send("pointermove", 270, 30, properties);
    f.send("pointerup", 270, 30, properties);
    expect(f.group.hasAttribute("data-glass-held")).toBe(false);
    expect(f.highlight.style.width).toBeUndefined();
    expect(f.optics).not.toHaveBeenCalled();
    expect(f.commit).not.toHaveBeenCalled();
    expect(f.restore).not.toHaveBeenCalled();
  });

  it("leaves normal clicks and small pointer movements alone", () => {
    const f = fixture();
    const clicked = vi.fn();
    f.group.addEventListener("click", clicked);
    f.send("pointerdown", 50, 30);
    f.send("pointermove", 53, 30);
    f.send("pointerup", 53, 30);
    expect(f.group.dispatchEvent(event("click", { detail: 1 }))).toBe(true);
    expect(clicked).toHaveBeenCalledOnce();
    expect(f.commit).not.toHaveBeenCalled();
    expect(f.restore).toHaveBeenCalledOnce();
    expect(f.group.hasAttribute("data-glass-held")).toBe(false);
  });

  it.each(["mouse", "touch", "pen"])("previews and commits a %s drag, suppressing its stale click but allowing keyboard activation", (pointerType) => {
    const f = fixture();
    f.send("pointerdown", 50, 30, { pointerType });
    f.send("pointermove", 1000, 30, { pointerType });
    expect(f.group.hasAttribute("data-dragging")).toBe(true);
    expect(f.buttons[2].hasAttribute("data-motion-preview")).toBe(true);
    expect(f.highlight.style.left).toBe("234px");
    f.send("pointerup", 1000, 30, { pointerType });
    expect(f.commit).toHaveBeenCalledWith(f.buttons[2]);
    expect(f.buttons[2].focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(f.group.hasAttribute("data-dragging")).toBe(false);
    expect(f.buttons[2].hasAttribute("data-motion-preview")).toBe(false);
    expect(f.group.dispatchEvent(event("click", { detail: 1 }))).toBe(false);
    expect(f.group.dispatchEvent(event("click", { detail: 0 }))).toBe(true);
  });

  it("supports a vertical touch drag from the selected thumb", () => {
    const f = fixture(true);
    f.send("pointerdown", 50, 30, { pointerType: "touch" });
    f.send("pointermove", 50, 110, { pointerType: "touch" });
    f.send("pointerup", 50, 110, { pointerType: "touch" });
    expect(f.commit).toHaveBeenCalledWith(f.buttons[1]);
    expect(f.highlight.style.top).toBe("79px");
  });

  it.each(["mouse", "pen"])("stretches a blocked vertical %s pull while keeping the horizontal track anchored", (pointerType) => {
    const f = fixture();
    f.send("pointerdown", 50, 30, { pointerType });
    f.send("pointermove", 50, -250, { pointerType });
    expect(f.group.hasAttribute("data-dragging")).toBe(true);
    expect(f.highlight.style.top).toBe("-1px");
    expect(f.highlight.style.left).toBe("4px");
    expect(f.highlight.style.transformOrigin).toBe("50% 100%");
    const sy = Number(f.highlight.style.transform?.match(/scale\([^,]+, ([^)]+)\)/)?.[1]);
    expect(sy).toBeGreaterThan(1.08);
    expect(sy).toBeLessThan(1.14);
    expect(f.optics).toHaveBeenLastCalledWith(112, 62, 18);
    f.send("pointerup", 50, -250, { pointerType });
    expect(f.commit).not.toHaveBeenCalled();
    expect(f.restore).toHaveBeenCalledOnce();
  });

  it("stretches both axes at a blocked corner without accumulating size into hover morphs", () => {
    const f = fixture();
    f.send("pointerdown", 50, 30);
    f.send("pointermove", -800, -800);
    expect(f.highlight.style).toMatchObject({ left: "-6px", top: "-1px", width: "112px", height: "62px", transformOrigin: "100% 100%" });
    expect(f.highlight.style.transform).not.toBe("scale(1, 1)");
    f.send("pointermove", 160, 30);
    f.advance(260);
    expect(f.highlight.style).toMatchObject({ width: "112px", height: "62px", transform: "scale(1, 1)", top: "-1px" });
  });

  it("keeps a vertical track anchored under a blocked horizontal pull", () => {
    const f = fixture(true);
    f.send("pointerdown", 50, 30);
    f.send("pointermove", 800, 30);
    expect(f.highlight.style.left).toBe("4px");
    expect(f.highlight.style.top).toBe("-1px");
    expect(f.highlight.style.transformOrigin).toBe("0% 50%");
    expect(f.highlight.style.transform).not.toBe("scale(1, 1)");
    f.send("pointercancel", 800, 30);
    expect(f.commit).not.toHaveBeenCalled();
    expect(f.restore).toHaveBeenCalledOnce();
  });

  it("skips decorative stretch under reduced motion without dropping a diagonal touch grab", () => {
    const f = fixture();
    f.setReducedMotion(true);
    f.send("pointerdown", 50, 30);
    f.send("pointermove", -500, -500);
    expect(f.highlight.style.transform).toBe("scale(1, 1)");
    f.send("pointercancel", -500, -500);
    f.send("pointerdown", 50, 30, { pointerType: "touch" });
    f.send("pointermove", 60, 150, { pointerType: "touch" });
    expect(f.group.hasAttribute("data-dragging")).toBe(true);
    expect(f.group.hasAttribute("data-glass-held")).toBe(true);
    expect(f.highlight.style.transform).toBe("scale(1, 1)");
    f.send("pointerup", 160, 30, { pointerType: "touch" });
    expect(f.commit).toHaveBeenCalledWith(f.buttons[1]);
  });

  it("keeps native touch scrolling available when starting on an unselected option", () => {
    const f = fixture();
    f.send("pointerdown", 160, 30, { pointerType: "touch", target: f.buttons[1] });
    f.send("pointermove", 163, 150, { pointerType: "touch" });
    expect(f.group.hasAttribute("data-dragging")).toBe(false);
    f.send("pointercancel", 163, 150, { pointerType: "touch" });
    expect(f.commit).not.toHaveBeenCalled();
    expect(f.restore).not.toHaveBeenCalled();
    expect(f.buttons[1].capture.size).toBe(0);
    expect(f.group.hasAttribute("data-glass-held")).toBe(false);
  });

  it("retains a long touch grab when implicit capture moves from a nested icon to its button", () => {
    const f = fixture();
    const icon = new TestElement({ left: 25, top: 10, width: 30, height: 30 });
    icon.parentElement = f.buttons[0];
    f.send("pointerdown", 50, 30, { pointerType: "touch", target: icon });
    expect(f.buttons[0].hasPointerCapture(1)).toBe(true);
    f.group.dispatchEvent(event("lostpointercapture", { pointerId: 1, target: icon }));
    f.advance(800);
    const menu = event("contextmenu", { target: icon });
    f.group.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
    expect(f.group.hasAttribute("data-glass-held")).toBe(true);
    // Initial movement may be mostly across the blocked axis before the finger
    // travels towards another choice. It must stay attached throughout.
    f.send("pointermove", 52, 42, { pointerType: "touch" });
    expect(f.group.hasAttribute("data-dragging")).toBe(true);
    f.send("pointermove", 160, 30, { pointerType: "touch" });
    f.send("pointerup", 160, 30, { pointerType: "touch" });
    expect(f.commit).toHaveBeenCalledWith(f.buttons[1]);
    expect(f.restore).not.toHaveBeenCalled();
    expect(f.buttons[0].capture.size).toBe(0);
  });

  it("cancels on genuine capture loss and accepts the next touch gesture", () => {
    const f = fixture();
    f.send("pointerdown", 50, 30, { pointerType: "touch" });
    f.buttons[0].capture.delete(1);
    f.group.dispatchEvent(event("lostpointercapture", { pointerId: 1, target: f.buttons[0] }));
    expect(f.group.hasAttribute("data-glass-held")).toBe(false);
    expect(f.restore).toHaveBeenCalledOnce();
    f.send("pointerdown", 50, 30, { pointerType: "touch" });
    f.send("pointermove", 160, 30, { pointerType: "touch" });
    f.send("pointerup", 160, 30, { pointerType: "touch" });
    expect(f.commit).toHaveBeenCalledWith(f.buttons[1]);
  });

  it("snaps back without activating the already selected option", () => {
    const f = fixture();
    f.send("pointerdown", 50, 30);
    f.send("pointermove", 20, 30);
    expect(f.highlight.style.left).toBe("-6px");
    f.send("pointerup", 20, 30);
    expect(f.restore).toHaveBeenCalledOnce();
    expect(f.commit).not.toHaveBeenCalled();
    expect(f.group.hasAttribute("data-glass-held")).toBe(false);
  });

  it.each(["pointercancel", "escape", "blur", "resize"])("restores a held press before the drag threshold on %s", (reason) => {
    const f = fixture();
    f.send("pointerdown", 50, 30);
    if (reason === "pointercancel") f.send(reason, 50, 30);
    else if (reason === "escape") f.documentTarget.dispatchEvent(event("keydown", { key: "Escape" }));
    else f.windowTarget.dispatchEvent(event(reason));
    f.send("pointerup", 50, 30);
    expect(f.restore).toHaveBeenCalledOnce();
    expect(f.commit).not.toHaveBeenCalled();
    expect(f.group.hasAttribute("data-glass-held")).toBe(false);
    expect(f.buttons[0].hasAttribute("data-motion-preview")).toBe(false);
  });

  it("removes active gesture listeners when the control is detached", () => {
    const f = fixture();
    f.send("pointerdown", 50, 30);
    f.send("pointermove", 270, 30);
    cleanup();
    f.send("pointerup", 270, 30);
    expect(f.restore).toHaveBeenCalledOnce();
    expect(f.commit).not.toHaveBeenCalled();
    expect(f.group.hasAttribute("data-dragging")).toBe(false);
    expect(f.group.hasAttribute("data-glass-held")).toBe(false);
    expect(f.buttons[0].capture.size).toBe(0);
  });

  it.each(["mouse", "touch", "pen"])("keeps unselected options clickable and scrollable after a %s drag", (pointerType) => {
    const f = fixture();
    f.send("pointerdown", 50, 30);
    f.send("pointermove", 270, 30);
    f.send("pointerup", 270, 30);
    f.commit.mockClear();
    f.send("pointerdown", 160, 30, { pointerType, target: f.buttons[1] });
    f.send("pointermove", 270, 100, { pointerType });
    f.send("pointerup", 270, 100, { pointerType });
    expect(f.group.hasAttribute("data-dragging")).toBe(false);
    expect(f.commit).not.toHaveBeenCalled();
    expect(f.group.dispatchEvent(event("click", { detail: 1 }))).toBe(true);
  });

  it("never commits a disabled target", () => {
    const f = fixture();
    f.buttons[1].disabled = true;
    f.send("pointerdown", 50, 30);
    f.send("pointermove", 205, 30);
    f.send("pointerup", 205, 30);
    expect(f.commit).toHaveBeenCalledWith(f.buttons[2]);
  });

  it("ignores secondary pointers and restores on the matching cancellation", () => {
    const f = fixture();
    f.send("pointerdown", 50, 30);
    f.send("pointermove", 270, 30, { pointerId: 2 });
    expect(f.group.hasAttribute("data-dragging")).toBe(false);
    f.send("pointermove", 270, 30);
    f.send("pointercancel", 270, 30, { pointerId: 2 });
    expect(f.group.hasAttribute("data-dragging")).toBe(true);
    f.send("pointercancel", 270, 30);
    expect(f.restore).toHaveBeenCalledOnce();
    expect(f.commit).not.toHaveBeenCalled();
  });

  it.each(["escape", "blur", "resize"])("cancels on %s without committing", (reason) => {
    const f = fixture();
    f.send("pointerdown", 50, 30);
    f.send("pointermove", 270, 30);
    if (reason === "escape") f.documentTarget.dispatchEvent(event("keydown", { key: "Escape" }));
    else f.windowTarget.dispatchEvent(event(reason));
    expect(f.restore).toHaveBeenCalledOnce();
    expect(f.commit).not.toHaveBeenCalled();
    expect(f.group.hasAttribute("data-dragging")).toBe(false);
  });
});
