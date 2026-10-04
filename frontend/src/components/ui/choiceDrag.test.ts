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

function fixture(vertical = false, boxes?: [Box, Box, Box], parent?: Box) {
  const documentTarget = new EventTarget();
  const windowTarget = new EventTarget();
  vi.stubGlobal("document", documentTarget);
  vi.stubGlobal("window", windowTarget);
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
  cleanup = attachChoiceDrag(group as unknown as HTMLElement, highlight as unknown as HTMLElement, commit, restore, optics);
  const send = (type: string, x: number, y: number, properties: Record<string, unknown> = {}) => {
    const target = type === "pointerdown" ? group : documentTarget;
    target.dispatchEvent(event(type, { clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0, pointerType: "mouse", target: buttons[0], ...properties }));
  };
  return { group, buttons, highlight, commit, restore, optics, send, documentTarget, windowTarget };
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
    expect(f.buttons[0].capture.size).toBe(0);
    expect(f.commit).not.toHaveBeenCalled();
  });

  it.each([[812, 48, 196, 132], [196, 132, 812, 48], [400, 120, 36, 24]])("resizes to an unequal hovered tile before release (%i × %i to %i × %i)", (sourceWidth, sourceHeight, targetWidth, targetHeight) => {
    const source = { left: 110, top: 105, width: sourceWidth, height: sourceHeight };
    const target = { left: 130 + sourceWidth, top: 105, width: targetWidth, height: targetHeight };
    const f = fixture(false, [source, target, { left: 110, top: 285, width: 24, height: 24 }], { left: 100, top: 90, width: sourceWidth + targetWidth + 50, height: 240 });
    f.send("pointerdown", source.left + source.width / 4, source.top + source.height / 2);
    f.send("pointermove", target.left + target.width / 4, target.top + target.height / 2);
    expect(f.highlight.style).toMatchObject({ left: `${target.left - 106}px`, top: "9px", width: `${targetWidth + 12}px`, height: `${targetHeight + 12}px` });
    expect(f.optics).toHaveBeenLastCalledWith(targetWidth + 12, targetHeight + 12, 18);
    expect(f.buttons[1].hasAttribute("data-motion-preview")).toBe(true);
    expect(f.buttons[0].hasAttribute("data-motion-preview")).toBe(false);
    expect(f.buttons[0].classList.contains("is-selected")).toBe(true);
    expect(f.buttons[1].classList.contains("is-selected")).toBe(false);
    expect(f.commit).not.toHaveBeenCalled();
    expect(f.restore).not.toHaveBeenCalled();
    // Re-entering the original tile restores its own expanded dimensions while held.
    f.send("pointermove", source.left + source.width / 4, source.top + source.height / 2);
    expect(f.highlight.style).toMatchObject({ left: "4px", top: "9px", width: `${sourceWidth + 12}px`, height: `${sourceHeight + 12}px` });
    f.send("pointermove", target.left + target.width / 4, target.top + target.height / 2);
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
    expect(f.highlight.style.borderRadius).toBe("26px");
    expect(f.optics).toHaveBeenLastCalledWith(112, 62, 26);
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

  it("does not turn vertical touch scrolling across a horizontal row into a drag", () => {
    const f = fixture();
    f.send("pointerdown", 50, 30, { pointerType: "touch" });
    f.send("pointermove", 53, 150, { pointerType: "touch" });
    expect(f.group.hasAttribute("data-dragging")).toBe(false);
    f.send("pointercancel", 53, 150, { pointerType: "touch" });
    expect(f.commit).not.toHaveBeenCalled();
    expect(f.restore).toHaveBeenCalledOnce();
    expect(f.group.hasAttribute("data-glass-held")).toBe(false);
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
