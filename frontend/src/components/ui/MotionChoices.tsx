import { useEffect, useRef, type HTMLAttributes } from "react";

import { motionEase, playMotion, prefersReducedMotion } from "./motion.js";
import { attachChoiceDrag, choiceAxis } from "./choiceDrag.js";

type MotionChoicesProps = HTMLAttributes<HTMLElement> & { as?: "div" | "nav"; value: string; underline?: boolean };

export default function MotionChoices({ as: Tag = "div", value, underline = false, className = "", children, ...props }: MotionChoicesProps) {
  const groupRef = useRef<HTMLDivElement>(null);
  const highlightRef = useRef<HTMLSpanElement>(null);
  const initializedRef = useRef(false);
  const geometryRef = useRef("");
  const positionRef = useRef<((animate?: boolean) => void) | null>(null);

  useEffect(() => {
    const group = groupRef.current;
    const highlight = highlightRef.current;
    if (!group || !highlight) return;

    const position = (animate = false) => {
      if (group.hasAttribute("data-dragging")) return;
      if (!underline) group.dataset.motionAxis = choiceAxis(Array.from(group.querySelectorAll<HTMLButtonElement>(":scope > button")).map((button) => button.getBoundingClientRect()));
      const active = group.querySelector<HTMLElement>(".is-selected, [aria-current='page']");
      if (!active || !group.offsetWidth) {
        highlight.style.visibility = "hidden";
        initializedRef.current = false;
        return;
      }

      // Read the current visual rectangle before cancelling, so rapid changes stay continuous.
      const previous = highlight.getBoundingClientRect();
      const parent = group.getBoundingClientRect();
      const x = active.offsetLeft;
      const y = underline ? active.offsetTop + active.offsetHeight - 23 : active.offsetTop;
      const width = active.offsetWidth;
      const height = underline ? 2 : active.offsetHeight;
      const geometry = `${x},${y},${width},${height}`;
      if (geometryRef.current === geometry && initializedRef.current) return;
      geometryRef.current = geometry;
      const previousFilter = getComputedStyle(highlight).filter;
      highlight.getAnimations().forEach((animation) => animation.cancel());
      Object.assign(highlight.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`, borderRadius: underline ? "999px" : getComputedStyle(active).borderRadius, visibility: "visible" });

      if (animate && initializedRef.current && !prefersReducedMotion()) {
        const dx = previous.left - parent.left - x;
        const dy = previous.top - parent.top - y;
        // Soften only the moving background; the labels and navigation line stay crisp.
        const start = { transform: `translate(${dx}px, ${dy}px) scale(${previous.width / width}, ${previous.height / height})`, filter: underline ? "none" : previousFilter };
        const settle = { transform: `translate(${-dx * 0.015}px, ${-dy * 0.015}px) scale(1.008, 1)` };
        const finish = { transform: "translate(0, 0) scale(1, 1)", filter: "none" };
        const keyframes: Keyframe[] = underline ? [start, { ...settle, offset: 0.72 }, finish] : [
          { ...start, easing: motionEase },
          { filter: "blur(4.5px)", offset: 0.08, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
          { filter: "none", offset: 0.28 },
          { ...settle, offset: 0.42, easing: motionEase },
          finish,
        ];
        // Clear blur early while the slower glide and its final settling continue.
        playMotion(highlight, keyframes, { duration: underline ? 420 : 720, easing: underline ? motionEase : "linear" });
      }
      initializedRef.current = true;
    };

    positionRef.current = position;
    position(true);
    const resize = new ResizeObserver(() => position());
    resize.observe(group);
    Array.from(group.children).forEach((child) => { if (child !== highlight) resize.observe(child); });
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => { highlight.getAnimations().forEach((animation) => animation.cancel()); position(); };
    media.addEventListener("change", stop);
    return () => { resize.disconnect(); media.removeEventListener("change", stop); };
  }, [value, underline, children]);

  useEffect(() => {
    const group = groupRef.current;
    const highlight = highlightRef.current;
    if (underline || !group || !highlight) return;
    // Keep pointer-click suppression alive across the render that commits a drag.
    const detach = attachChoiceDrag(group, highlight,
      (button) => { geometryRef.current = ""; button.click(); },
      () => { geometryRef.current = ""; positionRef.current?.(true); },
    );
    return () => { positionRef.current = null; detach(); };
  }, [underline, Tag]);

  useEffect(() => {
    const highlight = highlightRef.current;
    return () => { highlight?.getAnimations().forEach((animation) => animation.cancel()); };
  }, []);

  return (
    <Tag ref={groupRef} className={`${className} motion-choices${underline ? " motion-choices-underline" : ""}`} {...props}>
      <span ref={highlightRef} className="motion-highlight" aria-hidden="true" />
      {children}
    </Tag>
  );
}
