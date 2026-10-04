import { useCallback, useEffect, useId, useRef, type HTMLAttributes } from "react";

import { motionEase, playMotion, prefersReducedMotion } from "./motion.js";
import type { GlassCorners } from "./glassVelocity.js";
import { attachChoiceDrag, choiceLayoutAxis } from "./choiceDrag.js";
import ChromaticRefraction from "./ChromaticRefraction.js";
import { choiceRefractionMap, choiceSpringDuration, choiceSpringFrames } from "./choiceGlass.js";

type MotionChoicesProps = HTMLAttributes<HTMLElement> & { as?: "div" | "nav"; value: string; underline?: boolean };

export default function MotionChoices({ as: Tag = "div", value, underline = false, className = "", children, ...props }: MotionChoicesProps) {
  const groupRef = useRef<HTMLDivElement>(null);
  const highlightRef = useRef<HTMLSpanElement>(null);
  const filterId = `choice-glass-${useId().replace(/:/g, "")}`;
  const lensRef = useRef<SVGFilterElement>(null);
  const mapRef = useRef<SVGFEImageElement>(null);
  const opticsRef = useRef("");
  const heldRef = useRef(false);
  const initializedRef = useRef(false);
  const geometryRef = useRef("");
  const positionRef = useRef<((animate?: boolean) => void) | null>(null);

  const updateOptics = useCallback((width: number, height: number, radius: number, corners?: GlassCorners) => {
    const highlight = highlightRef.current;
    const optics = `${width},${height},${radius},${corners?.join(",") ?? ""}`;
    if (underline || opticsRef.current === optics || !highlight || !lensRef.current || !mapRef.current) return;
    const map = choiceRefractionMap(width, height, radius, corners);
    const canvas = document.createElement("canvas");
    canvas.width = map.width;
    canvas.height = map.height;
    const context = canvas.getContext("2d");
    if (!context) return;
    const image = context.createImageData(map.width, map.height);
    image.data.set(map.pixels);
    context.putImageData(image, 0, 0);
    mapRef.current.setAttribute("href", canvas.toDataURL());
    [lensRef.current, mapRef.current].forEach((element) => {
      element.setAttribute("width", String(width));
      element.setAttribute("height", String(height));
    });
    highlight.style.setProperty("--choice-refraction", `url("#${filterId}")`);
    opticsRef.current = optics;
  }, [filterId, underline]);

  useEffect(() => {
    const group = groupRef.current;
    const highlight = highlightRef.current;
    if (!group || !highlight) return;

    const position = (animate = false) => {
      if (group.hasAttribute("data-glass-held")) return;
      if (!underline) group.dataset.motionAxis = choiceLayoutAxis(Array.from(group.querySelectorAll<HTMLButtonElement>(":scope > button")));
      const active = group.querySelector<HTMLElement>(".is-selected, [aria-current='page']");
      if (!active || !group.offsetWidth) {
        highlight.style.visibility = "hidden";
        initializedRef.current = false;
        heldRef.current = false;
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
      if (geometryRef.current === geometry && initializedRef.current && !heldRef.current) return;
      geometryRef.current = geometry;
      const activeRadius = getComputedStyle(active).borderRadius;
      const radius = parseFloat(activeRadius);
      updateOptics(width, height, Number.isFinite(radius) ? radius : 12);
      const previousFilter = getComputedStyle(highlight).filter;
      highlight.getAnimations().forEach((animation) => animation.cancel());
      Object.assign(highlight.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`, borderRadius: underline ? "999px" : activeRadius, visibility: "visible", transformOrigin: "center", transform: "none", filter: "none" });

      if (animate && initializedRef.current && !prefersReducedMotion()) {
        // Centre-based scaling preserves the sampled rectangle when sizes differ.
        const dx = previous.left - parent.left - x + (underline ? 0 : (previous.width - width) / 2);
        const dy = previous.top - parent.top - y + (underline ? 0 : (previous.height - height) / 2);
        // The lens refracts underlying content; its centre and navigation remain clear.
        const start = { transform: `translate(${dx}px, ${dy}px) scale(${previous.width / width}, ${previous.height / height})`, filter: underline ? "none" : previousFilter };
        const settle = { transform: `translate(${-dx * 0.015}px, ${-dy * 0.015}px) scale(1.008, 1)` };
        const finish = { transform: "translate(0, 0) scale(1, 1)", filter: "none" };
        const keyframes = underline ? [start, { ...settle, offset: 0.72 }, finish] : choiceSpringFrames({
          dx, dy, width, height, landFromExpanded: heldRef.current, scaleX: previous.width / width, scaleY: previous.height / height, filter: previousFilter,
        });
        playMotion(highlight, keyframes, { duration: underline ? 420 : choiceSpringDuration, easing: underline ? motionEase : "linear" });
      }
      heldRef.current = false;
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
  }, [value, underline, children, filterId, updateOptics]);

  useEffect(() => {
    const group = groupRef.current;
    const highlight = highlightRef.current;
    if (underline || !group || !highlight) return;
    // Keep pointer-click suppression alive across the render that commits a drag.
    const detach = attachChoiceDrag(group, highlight,
      (button) => { geometryRef.current = ""; button.click(); },
      () => { geometryRef.current = ""; positionRef.current?.(true); },
      (width, height, radius, corners) => { heldRef.current = true; updateOptics(width, height, radius, corners); },
    );
    return () => { positionRef.current = null; detach(); };
  }, [underline, Tag, updateOptics]);

  useEffect(() => {
    const highlight = highlightRef.current;
    return () => { highlight?.getAnimations().forEach((animation) => animation.cancel()); };
  }, []);

  return (
    <Tag ref={groupRef} className={`${className} motion-choices${underline ? " motion-choices-underline" : ""}`} {...props}>
      {!underline && <svg className="motion-glass-defs" width="0" height="0" aria-hidden="true" focusable="false">
        <defs>
          <filter ref={lensRef} id={filterId} x="0" y="0" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feImage ref={mapRef} x="0" y="0" preserveAspectRatio="none" result="rim" />
            <ChromaticRefraction />
          </filter>
        </defs>
      </svg>}
      <span ref={highlightRef} className="motion-highlight" aria-hidden="true" />
      {children}
    </Tag>
  );
}
