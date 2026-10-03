import { useEffect, useRef, type HTMLAttributes } from "react";

import { playMotion, prefersReducedMotion } from "./motion.js";

type MotionChoicesProps = HTMLAttributes<HTMLElement> & { as?: "div" | "nav"; value: string; underline?: boolean };

export default function MotionChoices({ as: Tag = "div", value, underline = false, className = "", children, ...props }: MotionChoicesProps) {
  const groupRef = useRef<HTMLDivElement>(null);
  const highlightRef = useRef<HTMLSpanElement>(null);
  const initializedRef = useRef(false);
  const geometryRef = useRef("");

  useEffect(() => {
    const group = groupRef.current;
    const highlight = highlightRef.current;
    if (!group || !highlight) return;

    const position = (animate = false) => {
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
      Object.assign(highlight.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`, visibility: "visible" });

      if (animate && initializedRef.current && !prefersReducedMotion()) {
        const dx = previous.left - parent.left - x;
        const dy = previous.top - parent.top - y;
        // Soften only the moving background; the labels and navigation line stay crisp.
        playMotion(highlight, [
          { transform: `translate(${dx}px, ${dy}px) scale(${previous.width / width}, ${previous.height / height})`, filter: underline ? "none" : previousFilter },
          { filter: underline ? "none" : "blur(1.5px)", offset: 0.3 },
          { transform: `translate(${-dx * 0.025}px, ${-dy * 0.025}px) scale(1.015, 1)`, filter: "none", offset: 0.72 },
          { transform: "translate(0, 0) scale(1, 1)", filter: "none" },
        ], { duration: 420 });
      }
      initializedRef.current = true;
    };

    position(true);
    const resize = new ResizeObserver(() => position());
    resize.observe(group);
    Array.from(group.children).forEach((child) => { if (child !== highlight) resize.observe(child); });
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => { highlight.getAnimations().forEach((animation) => animation.cancel()); position(); };
    media.addEventListener("change", stop);
    return () => { resize.disconnect(); media.removeEventListener("change", stop); };
  }, [value, underline]);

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
