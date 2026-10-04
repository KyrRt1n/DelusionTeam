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

export function attachChoiceDrag(group: HTMLElement, highlight: HTMLElement, commit: (button: HTMLButtonElement) => void, restore: () => void, optics?: (width: number, height: number, radius: number) => void) {
  let gesture: { pointerId: number; startX: number; startY: number; button: HTMLButtonElement; dragged: boolean; axis: ChoiceAxis; grabX: number; grabY: number } | null = null;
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
    const distance = gesture.axis === "horizontal" ? Math.abs(dx) : gesture.axis === "vertical" ? Math.abs(dy) : Math.hypot(dx, dy);
    if (!gesture.dragged && distance < 6) return;
    const parent = group.getBoundingClientRect();
    if (!gesture.dragged) {
      gesture.dragged = true;
      group.setAttribute("data-dragging", "");
      gesture.button.setPointerCapture(event.pointerId);
    }
    event.preventDefault();
    const available = buttons();
    const next = available[closestChoice(available.map((button) => button.getBoundingClientRect()), event.clientX, event.clientY)] ?? null;
    if (next) {
      const target = next.getBoundingClientRect();
      const width = target.width + 12;
      const height = target.height + 12;
      const borderRadius = parseFloat(getComputedStyle(next).borderRadius);
      const radius = (Number.isFinite(borderRadius) ? borderRadius : 12) + 6;
      const left = Math.max(-6, Math.min(parent.width - width + 6, event.clientX - parent.left - gesture.grabX * target.width - 6));
      const top = Math.max(-6, Math.min(parent.height - height + 6, event.clientY - parent.top - gesture.grabY * target.height - 6));
      Object.assign(highlight.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, borderRadius: `${radius}px` });
      optics?.(width, height, radius);
    }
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
  const keyDown = (event: KeyboardEvent) => { if (event.key === "Escape" && gesture) { event.preventDefault(); finish(false); } };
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
    gesture = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, button, dragged: false, axis: choiceAxis(available.map((item) => item.getBoundingClientRect())), grabX: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), grabY: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) };
    const parent = group.getBoundingClientRect();
    const borderRadius = parseFloat(getComputedStyle(button).borderRadius);
    const radius = (Number.isFinite(borderRadius) ? borderRadius : 12) + 6;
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
