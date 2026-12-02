import { elasticGlassGeometry, elasticGlassSpringFrames } from "./elasticGlassGeometry.js";
import { installGlassPullPrism, type GlassPullPrismFactory } from "./glassPullPrism.js";
import { playMotion } from "./motion.js";

const surfaceSelector = ".glass-surface[data-glass-elastic='true'], .choice-grid:not(.motion-choices) > button.is-selected, .settings-choice-grid:not(.motion-choices) > button.is-selected, .allergen-chips > button.is-selected, .allergen-card.is-selected, .select-popover, .auth-menu-popover, .budget-card";
const excludedSelector = ".photo-glass-badge, [data-glass-elastic='false'], [data-closing], input, textarea, select, [contenteditable='true'], [disabled], [aria-disabled='true']";
// A press on an action inside a surface is a click, never the start of a pull.
const controlSelector = "button, a";

function material(surface: HTMLElement, prismFactory: GlassPullPrismFactory) {
  const original = new Map<string, string>();
  const change = (property: string, value: string) => {
    original.set(property, surface.style.getPropertyValue(property));
    surface.style.setProperty(property, value);
  };
  let shell = surface.querySelector<HTMLElement>(":scope > .glass-lens");
  const existing = shell;
  const previousTransform = shell?.style.transform ?? "";
  const previousOrigin = shell?.style.transformOrigin ?? "";
  if (!shell) {
    const style = getComputedStyle(surface);
    shell = document.createElement("span");
    shell.setAttribute("aria-hidden", "true");
    shell.setAttribute("data-elastic-glass-shell", "");
    Object.assign(shell.style, {
      position: "absolute", inset: `-${style.borderTopWidth} -${style.borderRightWidth} -${style.borderBottomWidth} -${style.borderLeftWidth}`,
      pointerEvents: "none", zIndex: "-1", boxSizing: "border-box", borderRadius: style.borderRadius,
      background: style.background, borderTop: style.borderTop, borderRight: style.borderRight, borderBottom: style.borderBottom, borderLeft: style.borderLeft,
      boxShadow: style.boxShadow, backdropFilter: "none",
    });
    shell.style.setProperty("-webkit-backdrop-filter", "none");
    // A popover's opacity/filter animation is a backdrop root. Its child shell
    // cannot sample the page behind it; retain the original surface's blur.
    // The tinted shell stretches over that same blurred backdrop throughout.
    surface.append(shell);
    change("isolation", "isolate");
    if (style.position === "static") change("position", "relative");
    change("background", "transparent");
    change("border-color", "transparent");
    change("box-shadow", "none");
    change("overflow", "visible");
  } else change("overflow", "visible");
  // A shared lens stays outside the filtered foreground's backdrop root. For
  // generated materials, filter the entire already-blurred surface and its text.
  const foreground = existing ? surface.querySelector<HTMLElement>(":scope > .glass-content") ?? undefined : surface;
  const prism = prismFactory(existing ? shell : surface, foreground);
  change("cursor", "grabbing");
  change("user-select", "none");
  surface.setAttribute("data-glass-pulling", "");
  const restore = () => {
    prism?.dispose();
    if (existing) { existing.style.transform = previousTransform; existing.style.transformOrigin = previousOrigin; }
    else shell.remove();
    original.forEach((value, property) => value ? surface.style.setProperty(property, value) : surface.style.removeProperty(property));
    surface.removeAttribute("data-glass-pulling");
  };
  return { shell, restore, prism };
}

/** Delegate to current surfaces so new popovers and route content need no listeners. */
export function attachAnchoredGlassDrag(root: EventTarget = document, prismFactory: GlassPullPrismFactory = installGlassPullPrism) {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  let gesture: { surface: HTMLElement; pointerId: number; pointerType: string; x: number; y: number; width: number; height: number; dragged: boolean; material?: ReturnType<typeof material>; scaleX: number; scaleY: number } | null = null;
  let settling: { restore: () => void; animation: Animation | null } | null = null;
  let suppressClick: HTMLElement | null = null;
  const stopSettling = () => { const prior = settling; settling = null; prior?.animation?.cancel(); prior?.restore(); };
  const unlisten = () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", up);
    document.removeEventListener("pointercancel", cancel);
    document.removeEventListener("keydown", key);
    document.removeEventListener("lostpointercapture", cancel);
    document.removeEventListener("dragstart", nativeDrag);
    window.removeEventListener("blur", cancel);
    window.removeEventListener("resize", cancel);
  };
  const finish = (spring = true) => {
    const current = gesture;
    if (!current) return;
    gesture = null;
    unlisten();
    if (current.surface.hasPointerCapture(current.pointerId)) current.surface.releasePointerCapture(current.pointerId);
    if (!current.dragged || !current.material) return;
    suppressClick = current.surface;
    const animation = spring ? playMotion(current.material.shell, elasticGlassSpringFrames(current.scaleX, current.scaleY), { duration: 420, easing: "linear" }) : null;
    if (!animation) { current.material.restore(); return; }
    current.material.prism?.settle(420);
    const ending = { animation, restore: current.material.restore };
    settling = ending;
    void animation.finished.catch(() => undefined).then(() => { if (settling === ending) { settling = null; ending.restore(); } });
  };
  const move = (event: PointerEvent) => {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    if (!gesture.surface.isConnected) { finish(false); return; }
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.dragged) {
      if (Math.hypot(dx, dy) < 6) return;
      // Horizontal touch pulling is available; native vertical page/panel scrolling wins.
      if (gesture.pointerType === "touch" && Math.abs(dy) > Math.abs(dx) * 1.2) { finish(false); return; }
      gesture.dragged = true;
      gesture.material = material(gesture.surface, prismFactory);
      gesture.surface.setPointerCapture(event.pointerId);
    }
    event.preventDefault();
    const geometry = elasticGlassGeometry({ dx, dy, width: gesture.width, height: gesture.height });
    gesture.material?.prism?.update(dx, dy, gesture.width, gesture.height);
    gesture.scaleX = geometry.scaleX;
    gesture.scaleY = geometry.scaleY;
    Object.assign(gesture.material?.shell.style ?? {}, { transform: geometry.transform, transformOrigin: geometry.transformOrigin });
  };
  const up = (event: PointerEvent) => { if (event.pointerId === gesture?.pointerId) { if (gesture.dragged) move(event); finish(); } };
  const cancel = (event?: Event) => { if (!event || !("pointerId" in event) || event.pointerId === gesture?.pointerId) finish(false); };
  const key = (event: KeyboardEvent) => { if (event.key === "Escape" && gesture) { event.preventDefault(); finish(false); } };
  const nativeDrag = (event: DragEvent) => {
    // A link's native drag cancels pointer events before the glass can spring back.
    if (gesture?.surface.isConnected && event.target instanceof Element && !event.target.closest(excludedSelector) && gesture.surface.contains(event.target)) event.preventDefault();
  };
  const down = (raw: Event) => {
    const event = raw as PointerEvent;
    suppressClick = null;
    if (gesture || media.matches || !event.isPrimary || event.button !== 0 || !(event.target instanceof Element) || event.target.closest(excludedSelector)) return;
    const surface = event.target.closest(surfaceSelector);
    if (!(surface instanceof HTMLElement)) return;
    const control = event.target.closest(controlSelector);
    if (control && control !== surface && surface.contains(control)) return;
    const rect = surface.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    stopSettling();
    gesture = { surface, pointerId: event.pointerId, pointerType: event.pointerType, x: event.clientX, y: event.clientY, width: rect.width, height: rect.height, dragged: false, scaleX: 1, scaleY: 1 };
    document.addEventListener("pointermove", move, { passive: false });
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", cancel);
    document.addEventListener("keydown", key);
    document.addEventListener("lostpointercapture", cancel);
    document.addEventListener("dragstart", nativeDrag);
    window.addEventListener("blur", cancel);
    window.addEventListener("resize", cancel);
  };
  const click = (raw: Event) => {
    const event = raw as MouseEvent;
    if (suppressClick && event.detail > 0 && event.target instanceof Node && suppressClick.contains(event.target)) {
      suppressClick = null;
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  const reduce = () => { if (media.matches) { finish(false); stopSettling(); } };
  root.addEventListener("pointerdown", down);
  root.addEventListener("click", click, true);
  media.addEventListener("change", reduce);
  return () => { finish(false); stopSettling(); root.removeEventListener("pointerdown", down); root.removeEventListener("click", click, true); media.removeEventListener("change", reduce); };
}
