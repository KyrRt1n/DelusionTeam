import { useEffect, useRef, type MouseEvent } from "react";

import { playMotion } from "./motion.js";

const counters = ".stepper strong, .settings-stepper strong";

export function useMotionFeedback() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const observer = new MutationObserver((records) => {
      const updatedCounters = new Set<HTMLElement>();
      for (const record of records) {
        const element = record.target instanceof HTMLElement ? record.target : record.target.parentElement;
        const counter = element?.closest<HTMLElement>(counters);
        if (counter) updatedCounters.add(counter);
      }
      updatedCounters.forEach((counter) => playMotion(counter, [
        { opacity: 0.3, transform: "translateY(5px) scale(0.92)" },
        { opacity: 1, transform: "translateY(-1px) scale(1.04)", offset: 0.7 },
        { opacity: 1, transform: "translateY(0) scale(1)" },
      ], { duration: 280 }));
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
