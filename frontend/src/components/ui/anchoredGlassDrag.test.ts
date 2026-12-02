import { afterEach, describe, expect, it, vi } from "vitest";

import { attachAnchoredGlassDrag } from "./anchoredGlassDrag.js";

import type { GlassPullPrismFactory } from "./glassPullPrism.js";

class TestStyle {
  [key: string]: unknown;
  transform = "";
  transformOrigin = "";
  getPropertyValue(name: string) { const value = this[name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())]; return typeof value === "string" ? value : ""; }
  setProperty(name: string, value: string) { this[name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())] = value; }
  removeProperty(name: string) { delete this[name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())]; }
}
class TestElement extends EventTarget {
  isConnected = true;
  style = new TestStyle();
  attributes = new Map<string, string>();
  parentElement: TestElement | null = null;
  children: TestElement[] = [];
  capture = new Set<number>();
  resolveAnimation = () => {};
  cancelAnimation = vi.fn();
  animate = vi.fn((_frames: Keyframe[], _options: KeyframeAnimationOptions) => ({ finished: new Promise<void>((resolve) => { this.resolveAnimation = resolve; }), cancel: this.cancelAnimation }) as unknown as Animation);
  constructor(public classes: string[] = [], public tagName = "DIV") { super(); }
  getBoundingClientRect() { return { left: 10, top: 20, width: 300, height: 80 }; }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); }
  getAttribute(name: string) { return this.attributes.get(name) ?? null; }
  removeAttribute(name: string) { this.attributes.delete(name); }
  setPointerCapture(id: number) { this.capture.add(id); }
  hasPointerCapture(id: number) { return this.capture.has(id); }
  releasePointerCapture(id: number) { this.capture.delete(id); }
  append(child: TestElement) { child.parentElement = this; this.children.push(child); }
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((child) => child !== this); this.parentElement = null; }
  contains(child: TestElement): boolean { return child === this || this.children.some((item) => item.contains(child)); }
  querySelector(selector: string) { return this.children.find((child) => child.classes.includes(selector.includes("glass-content") ? "glass-content" : "glass-lens")) ?? null; }
  closest(selector: string): TestElement | null {
    if (selector === "button, a") return ["BUTTON", "A"].includes(this.tagName) ? this : this.parentElement?.closest(selector) ?? null;
    const has = (name: string) => this.classes.includes(name) && selector.includes(`.${name}`);
    const excluded = selector.includes("contenteditable") && (["INPUT", "TEXTAREA", "SELECT"].includes(this.tagName) || this.getAttribute("data-glass-elastic") === "false" || has("photo-glass-badge") || this.attributes.has("disabled") || this.attributes.has("data-closing"));
    const surface = !selector.includes("contenteditable") && (has("glass-surface") && this.getAttribute("data-glass-elastic") === "true" || ["select-popover", "auth-menu-popover", "budget-card"].some(has) || has("allergen-card") && this.classes.includes("is-selected") || this.tagName === "BUTTON" && this.classes.includes("is-selected") && ["choice-grid", "settings-choice-grid", "allergen-chips"].some((name) => this.parentElement?.classes.includes(name) && selector.includes(`.${name}`)));
    return excluded || surface ? this : this.parentElement?.closest(selector) ?? null;
  }
}
function event(type: string, props: Record<string, unknown> = {}) {
  const value = new Event(type, { cancelable: true });
  Object.entries(props).forEach(([key, property]) => Object.defineProperty(value, key, { value: property }));
  return value;
}
let detach = () => {};
afterEach(() => { detach(); detach = () => {}; vi.unstubAllGlobals(); });

function fixture(kind = "glass-surface", elastic = true, prismFactory?: GlassPullPrismFactory) {
  const root = new EventTarget();
  const windowTarget = new EventTarget();
  const media = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("document", Object.assign(root, { querySelector: () => null, createElement: () => new TestElement([], "SPAN") }));
  vi.stubGlobal("window", Object.assign(windowTarget, { matchMedia: () => media }));
  vi.stubGlobal("Node", TestElement);
  vi.stubGlobal("Element", TestElement);
  vi.stubGlobal("HTMLElement", TestElement);
  vi.stubGlobal("getComputedStyle", (element: TestElement) => ({
    position: "relative", borderTopWidth: "1px", borderRightWidth: "1px", borderBottomWidth: "1px", borderLeftWidth: "1px", borderRadius: "20px",
    borderTop: "1px solid white", borderRight: "1px solid white", borderBottom: "1px solid white", borderLeft: "1px solid white",
    background: "rgba(235, 246, 237, .78)", boxShadow: "0 2px 10px #1234", backdropFilter: element.style.getPropertyValue("backdrop-filter") || "blur(22px)", getPropertyValue: (name: string) => element.style.getPropertyValue(name),
  }));
  const selected = ["choice-grid", "settings-choice-grid", "allergen-chips"].includes(kind);
  const surface = new TestElement(selected ? ["is-selected"] : [kind, "is-selected"], selected ? "BUTTON" : "DIV");
  if (selected) new TestElement([kind]).append(surface);
  if (kind === "glass-surface" || kind === "photo-glass-badge") { surface.classes.push("glass-surface"); surface.setAttribute("data-glass-elastic", String(elastic)); }
  const content = new TestElement(["glass-content"]);
  const button = new TestElement([], "BUTTON");
  const label = new TestElement([], "SPAN");
  content.append(button);
  content.append(label);
  surface.append(content);
  const lens = new TestElement(["glass-lens"], "SPAN");
  lens.style.setProperty("backdrop-filter", 'url("#refraction")');
  if (kind === "glass-surface" || kind === "photo-glass-badge") surface.append(lens);
  surface.style.setProperty("overflow", "hidden");
  surface.style.setProperty("cursor", "pointer");
  detach = attachAnchoredGlassDrag(root, prismFactory);
  const send = (type: string, x = 50, y = 50, props: Record<string, unknown> = {}) => {
    const value = event(type, { target: label, isPrimary: true, button: 0, pointerId: 1, pointerType: "mouse", clientX: x, clientY: y, ...props });
    root.dispatchEvent(value);
    return value;
  };
  return { root, windowTarget, media, surface, content, button, label, lens, send };
}

describe("anchored glass pulling", () => {
  it.each(["auth-menu-popover", "select-popover", "choice-grid", "settings-choice-grid", "allergen-chips", "allergen-card", "budget-card", "glass-surface"])("refracts the backdrop and whole foreground of %s without moving native actions", (kind) => {
    const prism = { update: vi.fn(), settle: vi.fn(), dispose: vi.fn() };
    const factory = vi.fn(() => prism);
    const f = fixture(kind, true, factory);
    f.send("pointerdown"); f.send("pointermove", 150, 70);
    expect(factory).toHaveBeenCalledWith(kind === "glass-surface" ? f.lens : f.surface, kind === "glass-surface" ? f.content : f.surface);
    expect(f.surface.style.transform).toBe("");
    expect(f.button.style.transform).toBe("");
    expect(prism.update).toHaveBeenLastCalledWith(100, 20, 300, 80);
    f.send("pointerup", 150, 70);
    expect(prism.settle).toHaveBeenCalledWith(420);
    detach();
    expect(prism.dispose).toHaveBeenCalledOnce();
  });

  it("never creates stretch optics on excluded photo badges", () => {
    const factory = vi.fn();
    const f = fixture("photo-glass-badge", false, factory);
    f.send("pointerdown"); f.send("pointermove", 500, -500);
    expect(factory).not.toHaveBeenCalled();
  });

  it.each(["auth-menu-popover", "select-popover"])("keeps %s backdrop constant through pulling, spring return and cancellation", async (kind) => {
    const f = fixture(kind);
    f.surface.style.setProperty("backdrop-filter", "blur(22px) saturate(1.35)");
    f.surface.style.setProperty("-webkit-backdrop-filter", "blur(22px) saturate(1.35)");
    const backdrop = () => [f.surface.style.getPropertyValue("backdrop-filter"), f.surface.style.getPropertyValue("-webkit-backdrop-filter")];
    const before = backdrop();
    f.send("pointerdown");
    f.send("pointermove", 500, -500);
    expect(backdrop()).toEqual(before);
    const shell = f.surface.children.find((child) => child.attributes.has("data-elastic-glass-shell"))!;
    expect(shell.style.background).toBe("rgba(235, 246, 237, .78)");
    f.send("pointerup", 500, -500);
    expect(backdrop()).toEqual(before);
    shell.resolveAnimation();
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    expect(backdrop()).toEqual(before);
    expect(f.surface.children).not.toContain(shell);
    f.send("pointerdown"); f.send("pointermove", 500, -500);
    f.send("pointercancel");
    expect(backdrop()).toEqual(before);
    expect(f.surface.attributes.has("data-glass-pulling")).toBe(false);
  });

  it("stretches the mobile surface's real RGB lens while keeping labels and CTA geometry anchored", async () => {
    const f = fixture();
    const before = f.surface.getBoundingClientRect();
    f.send("pointerdown");
    f.send("pointermove", 500, -500);
    expect(f.lens.style.transform).not.toBe("");
    expect(f.lens.style.transformOrigin).toBe("0% 100%");
    expect(f.lens.style.getPropertyValue("backdrop-filter")).toBe('url("#refraction")');
    expect(f.surface.getBoundingClientRect()).toEqual(before);
    expect(f.surface.style.transform).toBe("");
    expect(f.content.style.transform).toBe("");
    expect(f.button.style.transform).toBe("");
    expect(f.surface.children).toHaveLength(2);
    f.send("pointerup", 500, -500);
    expect(f.lens.animate).toHaveBeenCalledOnce();
    expect(f.surface.capture.size).toBe(0);
    f.lens.resolveAnimation();
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    expect(f.lens.style.transform).toBe("");
    expect(f.surface.style.getPropertyValue("cursor")).toBe("pointer");
  });

  it.each(["choice-grid", "settings-choice-grid", "allergen-chips", "allergen-card", "select-popover", "auth-menu-popover", "budget-card"])("pulls %s material behind untouched content and restores all temporary styles", (kind) => {
    const f = fixture(kind);
    f.send("pointerdown");
    f.send("pointermove", -500, 500);
    const shell = f.surface.children.find((child) => child.attributes.has("data-elastic-glass-shell"));
    expect(shell?.getAttribute("aria-hidden")).toBe("true");
    expect(shell?.style.backdropFilter).toBe("none");
    expect(getComputedStyle(f.surface as unknown as HTMLElement).backdropFilter).toBe("blur(22px)");
    expect(shell?.style.zIndex).toBe("-1");
    expect(f.surface.style.getPropertyValue("background")).toBe("transparent");
    expect(f.surface.style.getPropertyValue("overflow")).toBe("visible");
    expect(f.content.style.transform).toBe("");
    f.send("pointercancel", -500, 500);
    expect(f.surface.children).toHaveLength(1);
    expect(f.surface.style.getPropertyValue("background")).toBe("");
    expect(f.surface.style.getPropertyValue("overflow")).toBe("hidden");
    expect(f.surface.attributes.has("data-glass-pulling")).toBe(false);
  });

  it.each(["photo-glass-badge", "glass-surface"])("completely excludes disabled photo/opt-out surface %s", (kind) => {
    const f = fixture(kind, false);
    f.send("pointerdown");
    expect(f.send("pointermove", 500, -500).defaultPrevented).toBe(false);
    expect(f.lens.style.transform).toBe("");
    expect(f.surface.capture.size).toBe(0);
    expect(f.send("click", 50, 50, { detail: 1 }).defaultPrevented).toBe(false);
  });

  it("preserves normal and keyboard activation, suppressing only a pointer click after a real pull", () => {
    const f = fixture();
    f.send("pointerdown"); f.send("pointermove", 53, 52); f.send("pointerup", 53, 52);
    expect(f.send("click", 53, 52, { detail: 1 }).defaultPrevented).toBe(false);
    f.send("pointerdown"); f.send("pointermove", 500, 50); f.send("pointercancel", 500, 50);
    expect(f.send("click", 500, 50, { detail: 0 }).defaultPrevented).toBe(false);
    expect(f.send("click", 500, 50, { detail: 1 }).defaultPrevented).toBe(true);
    expect(f.send("click", 500, 50, { detail: 1 }).defaultPrevented).toBe(false);
  });

  it.each(["before", "during"])("blocks native content dragging %s the elastic pull without cancelling pointer tracking", (when) => {
    const f = fixture();
    f.send("pointerdown");
    if (when === "during") f.send("pointermove", 50, -120);
    expect(f.send("dragstart").defaultPrevented).toBe(true);
    expect(f.send("pointermove", 50, -200).defaultPrevented).toBe(true);
    expect(f.surface.attributes.has("data-glass-pulling")).toBe(true);
    expect(f.lens.style.transform).not.toBe("");
    f.send("pointerup", 50, -200);
    expect(f.lens.animate).toHaveBeenCalledOnce();
    expect(f.send("click", 50, -200, { detail: 1 }).defaultPrevented).toBe(true);
    expect(f.send("dragstart").defaultPrevented).toBe(false);
  });

  it.each([{}, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }])("preserves plain/modifier link clicks %j and keyboard activation", (modifiers) => {
    const f = fixture();
    f.button.tagName = "A";
    f.send("pointerdown", 50, 50, { target: f.button, ...modifiers });
    f.send("pointerup", 50, 50, { target: f.button, ...modifiers });
    expect(f.send("click", 50, 50, { target: f.button, detail: 1, ...modifiers }).defaultPrevented).toBe(false);
    expect(f.send("click", 50, 50, { target: f.button, detail: 0 }).defaultPrevented).toBe(false);
  });

  it.each(["BUTTON", "A"])("never starts a pull from a %s inside the surface, so its click always lands", (tagName) => {
    const factory = vi.fn();
    const f = fixture("budget-card", true, factory);
    f.button.tagName = tagName;
    f.send("pointerdown", 50, 50, { target: f.button });
    expect(f.send("pointermove", 500, 50, { target: f.button }).defaultPrevented).toBe(false);
    f.send("pointerup", 500, 50, { target: f.button });
    expect(factory).not.toHaveBeenCalled();
    expect(f.surface.attributes.has("data-glass-pulling")).toBe(false);
    expect(f.send("click", 500, 50, { target: f.button, detail: 1 }).defaultPrevented).toBe(false);
  });

  it("leaves native dragging outside the current eligible surface and from inputs untouched", () => {
    const f = fixture();
    expect(f.send("dragstart").defaultPrevented).toBe(false);
    f.send("pointerdown");
    const outsideImage = new TestElement([], "IMG");
    expect(f.send("dragstart", 50, 50, { target: outsideImage }).defaultPrevented).toBe(false);
    const input = new TestElement([], "INPUT");
    f.content.append(input);
    expect(f.send("dragstart", 50, 50, { target: input }).defaultPrevented).toBe(false);
    const photoBadge = new TestElement(["photo-glass-badge"]);
    f.content.append(photoBadge);
    expect(f.send("dragstart", 50, 50, { target: photoBadge }).defaultPrevented).toBe(false);
    f.send("pointercancel");
    expect(f.send("dragstart").defaultPrevented).toBe(false);
  });

  it("preserves vertical/diagonal touch scrolling and allows horizontal touch pulling", () => {
    const f = fixture();
    f.send("pointerdown", 50, 50, { pointerType: "touch" });
    expect(f.send("pointermove", 60, 170, { pointerType: "touch" }).defaultPrevented).toBe(false);
    expect(f.surface.capture.size).toBe(0);
    expect(f.lens.style.transform).toBe("");
    f.send("pointerdown", 50, 50, { pointerType: "touch" });
    expect(f.send("pointermove", 170, 60, { pointerType: "touch" }).defaultPrevented).toBe(true);
    expect(f.surface.capture.size).toBe(1);
    f.send("pointercancel", 170, 60, { pointerType: "touch" });
    expect(f.lens.style.transform).toBe("");
  });

  it.each(["pointercancel", "escape", "blur", "resize", "detach"])("cleans the shell/capture/listeners on %s", (reason) => {
    const f = fixture("budget-card");
    f.send("pointerdown"); f.send("pointermove", 500, 50);
    if (reason === "detach") detach();
    else if (reason === "escape") f.send("keydown", 0, 0, { key: "Escape" });
    else if (reason === "blur" || reason === "resize") f.windowTarget.dispatchEvent(event(reason));
    else f.send(reason, 500, 50);
    expect(f.surface.children).toHaveLength(1);
    expect(f.surface.capture.size).toBe(0);
    expect(f.surface.style.getPropertyValue("cursor")).toBe("pointer");
    expect(f.send("pointermove", 700, 50).defaultPrevented).toBe(false);
    expect(f.send("dragstart").defaultPrevented).toBe(false);
  });

  it("disables or immediately clears decorative pulling with reduced motion", () => {
    const f = fixture();
    f.media.matches = true;
    f.send("pointerdown"); f.send("pointermove", 500, 50);
    expect(f.lens.style.transform).toBe("");
    f.media.matches = false;
    f.send("pointerdown"); f.send("pointermove", 500, 50);
    f.media.matches = true; f.media.dispatchEvent(event("change"));
    expect(f.lens.style.transform).toBe("");
    expect(f.surface.capture.size).toBe(0);
  });

  it.each(["before", "during"])("cleans a surface removed %s pulling without consuming further pointer moves", (when) => {
    const f = fixture("budget-card");
    f.send("pointerdown");
    if (when === "during") f.send("pointermove", 500, 50);
    f.surface.isConnected = false;
    expect(f.send("pointermove", 700, 50).defaultPrevented).toBe(false);
    expect(f.surface.children).toHaveLength(1);
    expect(f.surface.capture.size).toBe(0);
    expect(f.surface.style.getPropertyValue("overflow")).toBe("hidden");
    expect(f.send("pointermove", 900, 50).defaultPrevented).toBe(false);
  });
});
