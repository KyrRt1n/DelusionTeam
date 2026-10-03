type ChoiceBox = { left: number; top: number; width: number; height: number };
type ChoiceAxis = "horizontal" | "vertical" | "grid";

export function choiceAxis(boxes: ChoiceBox[]): ChoiceAxis {
  const first = boxes[0];
  if (!first || boxes.length < 2 || boxes.every((box) => Math.abs(box.top - first.top) < 2)) return "horizontal";
  if (boxes.every((box) => Math.abs(box.left - first.left) < 2)) return "vertical";
  return "grid";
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

export function attachChoiceDrag(group: HTMLElement, highlight: HTMLElement, commit: (button: HTMLButtonElement) => void, restore: () => void) {
  let gesture: { pointerId: number; startX: number; startY: number; button: HTMLButtonElement; dragged: boolean; axis: ChoiceAxis; rect: ChoiceBox } | null = null;
  let preview: HTMLButtonElement | null = null;
  let suppressClick = false;
  const buttons = () => Array.from(group.children).filter((child): child is HTMLButtonElement => child instanceof HTMLButtonElement && !child.disabled && child.getAttribute("aria-disabled") !== "true" && child.getBoundingClientRect().width > 0);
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
    gesture = null;
    removeGestureListeners();
    preview?.removeAttribute("data-motion-preview");
    preview = null;
    group.removeAttribute("data-dragging");
    if (current.button.hasPointerCapture(current.pointerId)) current.button.releasePointerCapture(current.pointerId);
    if (!current.dragged) return;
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
    const distance = gesture.axis === "horizontal" ? Math.abs(dx) : gesture.axis === "vertical" ? Math.abs(dy) : Math.hypot(dx, dy);
    if (!gesture.dragged && distance < 6) return;
    const parent = group.getBoundingClientRect();
    if (!gesture.dragged) {
      const rect = highlight.getBoundingClientRect();
      gesture.rect = { left: rect.left - parent.left, top: rect.top - parent.top, width: rect.width, height: rect.height };
      highlight.getAnimations().forEach((animation) => animation.cancel());
      Object.assign(highlight.style, { width: `${rect.width}px`, height: `${rect.height}px`, transform: "none", filter: "none" });
      gesture.dragged = true;
      group.setAttribute("data-dragging", "");
      gesture.button.setPointerCapture(event.pointerId);
    }
    event.preventDefault();
    const { rect, axis } = gesture;
    const left = Math.max(0, Math.min(parent.width - rect.width, rect.left + (axis === "vertical" ? 0 : dx)));
    const top = Math.max(0, Math.min(parent.height - rect.height, rect.top + (axis === "horizontal" ? 0 : dy)));
    Object.assign(highlight.style, { left: `${left}px`, top: `${top}px` });
    const available = buttons();
    const next = available[closestChoice(available.map((button) => button.getBoundingClientRect()), event.clientX, event.clientY)] ?? null;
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
  };
  const keyDown = (event: KeyboardEvent) => { if (event.key === "Escape" && gesture?.dragged) { event.preventDefault(); finish(false); } };
  const down = (event: PointerEvent) => {
    if (gesture || !event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return;
    suppressClick = false;
    const button = event.target.closest("button");
    if (!(button instanceof HTMLButtonElement) || button.parentElement !== group || button.disabled || button.getAttribute("aria-disabled") === "true") return;
    // Touch dragging starts on the selected thumb; other options keep normal page scrolling.
    if (event.pointerType !== "mouse" && !button.classList.contains("is-selected")) return;
    if (getComputedStyle(highlight).visibility === "hidden") return;
    const available = buttons();
    gesture = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, button, dragged: false, axis: choiceAxis(available.map((item) => item.getBoundingClientRect())), rect: { left: 0, top: 0, width: 0, height: 0 } };
    document.addEventListener("pointermove", move, { passive: false });
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", cancel);
    document.addEventListener("keydown", keyDown);
    window.addEventListener("blur", cancel);
    window.addEventListener("resize", cancel);
  };
  const click = (event: MouseEvent) => {
    // Ignore only the browser's follow-up pointer click, never keyboard/programmatic activation.
    if (suppressClick && event.detail > 0) { suppressClick = false; event.preventDefault(); event.stopImmediatePropagation(); }
  };
  group.addEventListener("pointerdown", down);
  group.addEventListener("click", click, true);
  group.addEventListener("lostpointercapture", cancel);
  return () => {
    finish(false);
    group.removeEventListener("pointerdown", down);
    group.removeEventListener("click", click, true);
    group.removeEventListener("lostpointercapture", cancel);
  };
}
