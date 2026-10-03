import { useEffect, useRef, type MouseEvent } from "react";

import { playMotion } from "./motion.js";

const counters = "[data-motion-counter]";

export function useMotionFeedback() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const values = new WeakMap<HTMLElement, string>();
    root.querySelectorAll<HTMLElement>(counters).forEach((counter) => values.set(counter, counter.textContent ?? ""));
    const observer = new MutationObserver((records) => {
      const updatedCounters = new Set<HTMLElement>();
      for (const record of records) {
        const element = record.target instanceof HTMLElement ? record.target : record.target.parentElement;
        const counter = element?.closest<HTMLElement>(counters);
        if (counter) updatedCounters.add(counter);
      }
      updatedCounters.forEach((counter) => {
        const value = counter.textContent ?? "";
        if (values.get(counter) === value) return;
        values.set(counter, value);
        // Sample before replacement so repeated clicks continue the current visual motion.
        const style = getComputedStyle(counter);
        const interrupted = counter.getAnimations().some((animation) => animation.playState === "running" || animation.pending);
        const lift = interrupted ? new DOMMatrixReadOnly(style.transform === "none" ? undefined : style.transform).m42 : 5;
        const initial = interrupted
          ? { opacity: style.opacity, transform: style.transform, filter: style.filter }
          : { opacity: 0.55, transform: "translateY(5px)", filter: "blur(3.5px)" };
        playMotion(counter, [
          { ...initial, easing: "cubic-bezier(0.22, 0.61, 0.36, 1)" },
          { opacity: 0.85, transform: `translateY(${lift * 0.6}px)`, offset: 0.35, easing: "cubic-bezier(0.4, 0, 0.6, 1)" },
          // Sharpen after 200 ms while the lift continues settling smoothly.
          { filter: "none", offset: 200 / 480 },
          { opacity: 1, transform: `translateY(${lift * 0.2}px)`, offset: 0.75 },
          { opacity: 1, transform: "translateY(0)", filter: "none" },
        ], { duration: 480, easing: "linear" });
      });
    });
    observer.observe(root, { childList: true, characterData: true, subtree: true });
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => { if (media.matches) root.getAnimations({ subtree: true }).forEach((animation) => animation.cancel()); };
    media.addEventListener("change", stop);
    return () => { observer.disconnect(); media.removeEventListener("change", stop); root.getAnimations({ subtree: true }).forEach((animation) => animation.cancel()); };
  }, []);

  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (!(event.target instanceof Element)) return;
    const control = event.target.closest<HTMLElement>("button, a, summary");
    if (!control || control.matches(":disabled, [aria-disabled='true'], .store-card") || control.closest(".motion-choices")) return;
    playMotion(control, [
      { scale: "0.97" },
      { scale: "1.012", offset: 0.65 },
      { scale: "1" },
    ], { duration: 300 });
  };

  return { rootRef, onClickCapture };
}
