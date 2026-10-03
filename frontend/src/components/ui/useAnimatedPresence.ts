import { useEffect, useRef, useState } from "react";

import { playMotion } from "./motion.js";

type PresenceKind = "dialog" | "drawer" | "popover";
const hiddenTransforms: Record<PresenceKind, string> = {
  dialog: "translateY(16px) scale(0.96)",
  drawer: "translateX(100%)",
  popover: "translateY(-6px) scale(0.96)",
};
const hiddenFilters: Record<PresenceKind, string> = {
  dialog: "blur(5px)",
  drawer: "none",
  popover: "blur(4px)",
};

export function useAnimatedPresence<Element extends HTMLElement>(open: boolean, kind: PresenceKind) {
  const [retained, setRetained] = useState(open);
  const panelRef = useRef<Element>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<Animation | null>(null);
  const present = open || retained;

  useEffect(() => {
    if (!present) animationRef.current = null;
    const panel = panelRef.current;
    if (!present || !panel) return;
    if (open) setRetained(true);
    let disposed = false;
    const style = getComputedStyle(panel);
    const initial = animationRef.current || !open
      ? { opacity: style.opacity, transform: style.transform, filter: style.filter }
      : { opacity: 0, transform: hiddenTransforms[kind], filter: hiddenFilters[kind] };
    const animation = playMotion(panel, [initial, {
      opacity: open ? 1 : 0,
      transform: open ? "none" : hiddenTransforms[kind],
      filter: open ? "none" : hiddenFilters[kind],
    }], { duration: open ? 440 : 220, fill: "both" });
    animationRef.current = animation;

    const backdrop = backdropRef.current;
    if (backdrop) {
      const backdropStyle = getComputedStyle(backdrop);
      const backdropFilter = backdropStyle.getPropertyValue("--motion-backdrop-filter").trim() || "none";
      playMotion(backdrop, [
        { opacity: open && !retained ? 0 : backdropStyle.opacity, backdropFilter: open && !retained ? "blur(0px) saturate(1)" : backdropStyle.backdropFilter },
        { opacity: open ? 1 : 0, backdropFilter: open ? backdropFilter : "blur(0px) saturate(1)" },
      ], { duration: open ? 440 : 220, fill: "both" });
    }

    if (!open) {
      if (animation) void animation.finished.then(() => { if (!disposed) setRetained(false); }).catch(() => undefined);
      else setRetained(false);
    }
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => {
      if (!media.matches) return;
      panel.getAnimations().forEach((item) => item.cancel());
      backdrop?.getAnimations().forEach((item) => item.cancel());
      if (!open) setRetained(false);
    };
    media.addEventListener("change", stop);
    // Keep the previous animation until the next effect can sample its visual state.
    return () => { disposed = true; media.removeEventListener("change", stop); };
  }, [open, present, kind]);

  useEffect(() => {
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    return () => {
      panel?.getAnimations().forEach((animation) => animation.cancel());
      backdrop?.getAnimations().forEach((animation) => animation.cancel());
    };
  }, [present]);

  return { present, panelRef, backdropRef, closing: !open };
}
