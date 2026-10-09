import { installGlassPullPrism, type GlassPullPrismFactory } from "./glassPullPrism.js";
import { elasticGlassGeometry } from "./elasticGlassGeometry.js";
import { createGlassVelocity, velocityGlassShape, type GlassCorners } from "./glassVelocity.js";

type ChoiceBox = { left: number; top: number; width: number; height: number };
type ChoiceAxis = "horizontal" | "vertical" | "grid";
type ChoiceSize = { width: number; height: number; radius: number };

export function choiceAxis(boxes: ChoiceBox[]): ChoiceAxis {
  const first = boxes[0];
  if (!first || boxes.length < 2 || boxes.every((box) => Math.abs(box.top - first.top) < 2)) return "horizontal";
  if (boxes.every((box) => Math.abs(box.left - first.left) < 2)) return "vertical";
  return "grid";
}

export function choiceLayoutAxis(buttons: readonly HTMLElement[]): ChoiceAxis {
  return choiceAxis(buttons.map((button) => ({ left: button.offsetLeft, top: button.offsetTop, width: button.offsetWidth, height: button.offsetHeight })));
}

export function closestChoice(boxes: ChoiceBox[], x: number, y: number): number {
  let closest = -1;
  let distance = Infinity;
  boxes.forEach((box, index) => {
    const dx = Math.max(box.left - x, 0, x - box.left - box.width);
    const dy = Math.max(box.top - y, 0, y - box.top - box.height);
    const nextDistance = dx * dx + dy * dy;
    if (nextDistance < distance) { closest = index; distance = nextDistance; }
  });
  return closest;
}

export function attachChoiceDrag(group: HTMLElement, highlight: HTMLElement, commit: (button: HTMLButtonElement) => void, restore: () => void, optics?: (width: number, height: number, radius: number, corners?: GlassCorners) => void, prismFactory: GlassPullPrismFactory = installGlassPullPrism) {
  let gesture: { pointerId: number; pointerType: string; startX: number; startY: number; clientX: number; clientY: number; button: HTMLButtonElement; dragged: boolean; axis: ChoiceAxis; grabX: number; grabY: number } | null = null;
  let preview: HTMLButtonElement | null = null;
  let suppressClick = false;
  let targetSize: ChoiceSize | null = null;
  let displayedSize: ChoiceSize | null = null;
  let morph: { from: ChoiceSize; to: ChoiceSize; start: number } | null = null;
  let morphFrame: number | null = null;
  let prism: ReturnType<GlassPullPrismFactory> = null;
  const velocity = createGlassVelocity();
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  const buttons = () => Array.from(group.children).filter((child): child is HTMLButtonElement => child instanceof HTMLButtonElement && !child.disabled && child.getAttribute("aria-disabled") !== "true" && child.getBoundingClientRect().width > 0);
  const stopMorph = () => {
    if (morphFrame !== null) cancelAnimationFrame(morphFrame);
    morphFrame = null;
    morph = null;
  };
  const paintSize = ({ width, height, radius }: ChoiceSize) => {
    if (!gesture) return;
    const parent = group.getBoundingClientRect();
    // Keep the same point within the tile under the pointer as the lens changes size.
    const track = (preview ?? gesture.button).getBoundingClientRect();
    const rawLeft = gesture.clientX - parent.left - gesture.grabX * (width - 12) - 6;
    const rawTop = gesture.clientY - parent.top - gesture.grabY * (height - 12) - 6;
    const left = gesture.axis === "vertical" ? track.left - parent.left - 6 : Math.max(-6, Math.min(parent.width - width + 6, rawLeft));
    const top = gesture.axis === "horizontal" ? track.top - parent.top - 6 : Math.max(-6, Math.min(parent.height - height + 6, rawTop));
    const stretch = elasticGlassGeometry({ dx: media.matches ? 0 : rawLeft - left, dy: media.matches ? 0 : rawTop - top, width, height });
    const fluid = media.matches ? null : velocityGlassShape(width, height, radius, velocity.at(performance.now()));
    Object.assign(highlight.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, borderRadius: fluid?.borderRadius ?? `${radius}px`, transform: fluid ? `${stretch.transform} scale(${fluid.scaleX}, ${fluid.scaleY})` : stretch.transform, transformOrigin: stretch.transformOrigin });
    displayedSize = { width, height, radius };
    if (fluid) optics?.(width, height, radius, fluid.corners);
    else optics?.(width, height, radius);
    if (!media.matches && (stretch.scaleX > 1 || stretch.scaleY > 1)) prism ??= prismFactory(highlight);
    prism?.update(media.matches ? 0 : rawLeft - left, media.matches ? 0 : rawTop - top, width, height);
  };
  const tick = (time: number) => {
    morphFrame = null;
    if (!gesture || !displayedSize) return;
    if (morph) {
      const progress = media.matches ? 1 : Math.max(0, Math.min(1, (time - morph.start) / 260));
      const ease = progress * progress * (3 - 2 * progress);
      const { from, to } = morph;
      paintSize({ width: from.width + (to.width - from.width) * ease, height: from.height + (to.height - from.height) * ease, radius: from.radius + (to.radius - from.radius) * ease });
      if (progress === 1) morph = null;
    } else paintSize(displayedSize);
    const speed = velocity.at(time);
    if (!media.matches && (morph || speed.x || speed.y)) morphFrame = requestAnimationFrame(tick);
  };
  const reduceMotion = () => {
    if (!media.matches) return;
    prism?.dispose(); prism = null;
    if (!gesture || !targetSize) return;
    stopMorph();
    velocity.reset();
    paintSize(targetSize);
  };
  const removeGestureListeners = () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", up);
    document.removeEventListener("pointercancel", cancel);
    document.removeEventListener("keydown", keyDown);
    window.removeEventListener("blur", cancel);
    window.removeEventListener("resize", cancel);
  };

  const finish = (accept: boolean) => {
    if (!gesture) return;
    const current = gesture;
    const chosen = preview;
    if (accept && current.dragged && !media.matches) prism?.settle();
    else { prism?.dispose(); prism = null; }
    gesture = null;
    stopMorph();
    targetSize = null;
    displayedSize = null;
    velocity.reset();
    removeGestureListeners();
    preview?.removeAttribute("data-motion-preview");
    preview = null;
    group.removeAttribute("data-dragging");
    group.removeAttribute("data-glass-held");
    if (current.button.hasPointerCapture(current.pointerId)) current.button.releasePointerCapture(current.pointerId);
    if (!current.dragged) { restore(); return; }
    suppressClick = true;
    if (accept && chosen && chosen.parentElement === group && !chosen.disabled && chosen.getAttribute("aria-disabled") !== "true" && !chosen.classList.contains("is-selected")) {
      chosen.focus({ preventScroll: true });
      commit(chosen);
    } else restore();
  };

  const move = (event: PointerEvent) => {
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    const distance = Math.hypot(dx, dy);
    if (!gesture.dragged && distance < 6) return;
    if (!gesture.dragged) {
      gesture.dragged = true;
      group.setAttribute("data-dragging", "");
    }
    velocity.sample(event.clientX, event.clientY, performance.now());
    gesture.clientX = event.clientX;
    gesture.clientY = event.clientY;
    event.preventDefault();
    const available = buttons();
    const next = available[closestChoice(available.map((button) => button.getBoundingClientRect()), event.clientX, event.clientY)] ?? null;
    if (next) {
      const target = next.getBoundingClientRect();
      const width = target.width + 12;
      const height = target.height + 12;
      const borderRadius = parseFloat(getComputedStyle(next).borderRadius);
      const radius = (Number.isFinite(borderRadius) ? borderRadius : 12) + 6;
      // Sample before retargeting; changing hover must never restart from stale dimensions.
      const visible = highlight.getBoundingClientRect();
      const visibleRadius = parseFloat(getComputedStyle(highlight).borderRadius);
      // Elastic transform is decorative; it must not accumulate into the size morph.
      const from = displayedSize ?? { width: visible.width, height: visible.height, radius: Number.isFinite(visibleRadius) ? visibleRadius : radius };
      paintSize(from);
      if (!targetSize || targetSize.width !== width || targetSize.height !== height || targetSize.radius !== radius) {
        stopMorph();
        targetSize = { width, height, radius };
        if (media.matches) paintSize(targetSize);
        else {
          morph = { from, to: targetSize, start: performance.now() };
          morphFrame = requestAnimationFrame(tick);
        }
      }
    }
    if (!media.matches && morphFrame === null && Math.hypot(velocity.at(performance.now()).x, velocity.at(performance.now()).y)) morphFrame = requestAnimationFrame(tick);
    if (next !== preview) {
      preview?.removeAttribute("data-motion-preview");
      preview = next;
      preview?.setAttribute("data-motion-preview", "");
    }
  };
  const up = (event: PointerEvent) => { if (event.pointerId === gesture?.pointerId) { if (gesture.dragged) move(event); finish(true); } };
  const cancel = (event?: Event) => {
    if (event && "pointerId" in event && event.pointerId !== gesture?.pointerId) return;
    finish(false);
    prism?.dispose(); prism = null;
  };
  const keyDown = (event: KeyboardEvent) => { if (event.key === "Escape" && gesture) { event.preventDefault(); finish(false); } };
  const lostCapture = (event: PointerEvent) => {
    // Touch implicitly captures a nested SVG/text node. Transferring it to the
    // selected button must not cancel the gesture when that child loses capture.
    if (gesture && event.target === gesture.button && !gesture.button.hasPointerCapture(event.pointerId)) cancel(event);
  };
  const contextMenu = (event: Event) => {
    if (gesture?.pointerType === "touch") event.preventDefault();
  };
  const down = (event: PointerEvent) => {
    if (gesture || !event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return;
    suppressClick = false;
    const button = event.target.closest("button");
    if (!(button instanceof HTMLButtonElement) || button.parentElement !== group || button.disabled || button.getAttribute("aria-disabled") === "true") return;
    // Only the selected thumb is draggable; other options keep normal clicks and scrolling.
    if (!button.classList.contains("is-selected")) return;
    if (getComputedStyle(highlight).visibility === "hidden") return;
    const available = buttons();
    const rect = button.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    gesture = { pointerId: event.pointerId, pointerType: event.pointerType, startX: event.clientX, startY: event.clientY, clientX: event.clientX, clientY: event.clientY, button, dragged: false, axis: choiceLayoutAxis(available), grabX: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), grabY: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) };
    prism?.dispose(); prism = null;
    velocity.reset();
    velocity.sample(event.clientX, event.clientY, performance.now());
    const parent = group.getBoundingClientRect();
    const borderRadius = parseFloat(getComputedStyle(button).borderRadius);
    const radius = (Number.isFinite(borderRadius) ? borderRadius : 12) + 6;
    targetSize = { width: rect.width + 12, height: rect.height + 12, radius };
    displayedSize = targetSize;
    highlight.getAnimations().forEach((animation) => animation.cancel());
    Object.assign(highlight.style, { left: `${rect.left - parent.left - 6}px`, top: `${rect.top - parent.top - 6}px`, width: `${rect.width + 12}px`, height: `${rect.height + 12}px`, borderRadius: `${radius}px`, transform: "none", filter: "none" });
    optics?.(rect.width + 12, rect.height + 12, radius);
    group.setAttribute("data-glass-held", "");
    preview = button;
    preview.setAttribute("data-motion-preview", "");
    document.addEventListener("pointermove", move, { passive: false });
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", cancel);
    document.addEventListener("keydown", keyDown);
    window.addEventListener("blur", cancel);
    window.addEventListener("resize", cancel);
    button.setPointerCapture(event.pointerId);
  };
  const click = (event: MouseEvent) => {
    // Ignore only the browser's follow-up pointer click, never keyboard/programmatic activation.
    if (suppressClick && event.detail > 0) { suppressClick = false; event.preventDefault(); event.stopImmediatePropagation(); }
  };
  group.addEventListener("pointerdown", down);
  group.addEventListener("click", click, true);
  group.addEventListener("lostpointercapture", lostCapture);
  group.addEventListener("contextmenu", contextMenu);
  media.addEventListener("change", reduceMotion);
  return () => {
    finish(false);
    prism?.dispose(); prism = null;
    group.removeEventListener("pointerdown", down);
    group.removeEventListener("click", click, true);
    group.removeEventListener("lostpointercapture", lostCapture);
    group.removeEventListener("contextmenu", contextMenu);
    media.removeEventListener("change", reduceMotion);
  };
}
