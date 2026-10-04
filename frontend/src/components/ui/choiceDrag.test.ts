import { afterEach, describe, expect, it, vi } from "vitest";

import { attachChoiceDrag, choiceAxis, closestChoice } from "./choiceDrag.js";

type Box = { left: number; top: number; width: number; height: number };
class TestElement extends EventTarget {
  parentElement: TestElement | null = null;
  children: TestElement[] = [];
  style: Record<string, string> = {};
  attributes = new Map<string, string>();
  classes = new Set<string>();
  classList = { contains: (name: string) => this.classes.has(name) };
  constructor(private box: Box) { super(); }
  getBoundingClientRect() { return { ...this.box, ...Object.fromEntries(Object.entries(this.style).filter(([key]) => ["left", "top", "width", "height"].includes(key)).map(([key, value]) => [key, parseFloat(value)])) }; }
  closest(): TestButton | null { return this instanceof TestButton ? this : this.parentElement?.closest() ?? null; }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  getAttribute(name: string) { return this.attributes.get(name) ?? null; }
  removeAttribute(name: string) { this.attributes.delete(name); }
  hasAttribute(name: string) { return this.attributes.has(name); }
  getAnimations() { return []; }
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

function fixture(vertical = false) {
  const documentTarget = new EventTarget();
  const windowTarget = new EventTarget();
  vi.stubGlobal("document", documentTarget);
  vi.stubGlobal("window", windowTarget);
  vi.stubGlobal("Element", TestElement);
  vi.stubGlobal("HTMLButtonElement", TestButton);
  vi.stubGlobal("getComputedStyle", () => ({ visibility: "visible" }));
  const group = new TestElement({ left: 0, top: 0, width: vertical ? 120 : 340, height: vertical ? 240 : 60 });
  const buttonAt = (index: number) => new TestButton({ left: vertical ? 10 : 10 + index * 110, top: vertical ? 5 + index * 80 : 5, width: 100, height: 50 });
  const buttons: [TestButton, TestButton, TestButton] = [buttonAt(0), buttonAt(1), buttonAt(2)];
  buttons[0].classes.add("is-selected");
  buttons.forEach((button) => { button.parentElement = group; });
  group.children = buttons;
  const highlight = new TestElement(buttons[0].getBoundingClientRect());
  const commit = vi.fn();
  const restore = vi.fn();
  cleanup = attachChoiceDrag(group as unknown as HTMLElement, highlight as unknown as HTMLElement, commit, restore);
  const send = (type: string, x: number, y: number, properties: Record<string, unknown> = {}) => {
    const target = type === "pointerdown" ? group : documentTarget;
    target.dispatchEvent(event(type, { clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0, pointerType: "mouse", target: buttons[0], ...properties }));
  };
  return { group, buttons, highlight, commit, restore, send, documentTarget, windowTarget };
}

describe("single-choice dragging", () => {
  it("recognizes rows, columns and wrapped grids", () => {
    const a = { left: 0, top: 0, width: 100, height: 50 };
    expect(choiceAxis([a, { ...a, left: 110 }])).toBe("horizontal");
    expect(choiceAxis([a, { ...a, top: 60 }])).toBe("vertical");
    expect(choiceAxis([a, { ...a, left: 110 }, { ...a, top: 60, width: 210 }])).toBe("grid");
  });

  it("hits wide grid options and clamps selection to the nearest edge", () => {
    const boxes = [{ left: 0, top: 0, width: 100, height: 50 }, { left: 110, top: 0, width: 100, height: 50 }, { left: 0, top: 60, width: 210, height: 50 }];
    expect(closestChoice(boxes, 5, 80)).toBe(2);
    expect(closestChoice(boxes, 500, 20)).toBe(1);
    expect(closestChoice(boxes, -100, 20)).toBe(0);
    expect(closestChoice([], 0, 0)).toBe(-1);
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
    expect(f.restore).not.toHaveBeenCalled();
  });

  it("previews and commits a mouse drag, suppressing its stale click but allowing keyboard activation", () => {
    const f = fixture();
    f.send("pointerdown", 50, 30);
    f.send("pointermove", 1000, 30);
    expect(f.group.hasAttribute("data-dragging")).toBe(true);
    expect(f.buttons[2].hasAttribute("data-motion-preview")).toBe(true);
    expect(f.highlight.style.left).toBe("240px");
    f.send("pointerup", 1000, 30);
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
    expect(f.highlight.style.top).toBe("85px");
  });

  it("does not turn vertical touch scrolling across a horizontal row into a drag", () => {
    const f = fixture();
    f.send("pointerdown", 50, 30, { pointerType: "touch" });
    f.send("pointermove", 53, 150, { pointerType: "touch" });
    expect(f.group.hasAttribute("data-dragging")).toBe(false);
    f.send("pointercancel", 53, 150, { pointerType: "touch" });
    expect(f.commit).not.toHaveBeenCalled();
    expect(f.restore).not.toHaveBeenCalled();
  });

  it("snaps back without activating the already selected option", () => {
    const f = fixture();
    f.send("pointerdown", 50, 30);
    f.send("pointermove", 20, 30);
    f.send("pointerup", 20, 30);
    expect(f.restore).toHaveBeenCalledOnce();
    expect(f.commit).not.toHaveBeenCalled();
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
