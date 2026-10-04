import { useEffect, useRef, useState, type RefObject } from "react";

import { playMotion } from "./motion.js";
import { popoverOrigin } from "./popoverOrigin.js";

type PresenceKind = "dialog" | "drawer" | "popover" | "toast";
const hiddenTransforms: Record<PresenceKind, string> = {
  dialog: "translateY(16px) scale(0.96)",
  toast: "translateY(12px) scale(0.96)",
  drawer: "translateX(100%)",
  popover: "translateY(-6px) scale(0.96)",
};
const hiddenFilters: Record<PresenceKind, string> = {
  dialog: "blur(5px)",
  toast: "blur(4px)",
  drawer: "none",
  popover: "blur(4px)",
};

export function useAnimatedPresence<Element extends HTMLElement>(open: boolean, kind: PresenceKind, triggerRef?: RefObject<HTMLElement>) {
  const [retained, setRetained] = useState(open);
  const panelRef = useRef<Element>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<Animation | null>(null);
  const present = open || retained;
  const originRef = useRef<Keyframe | null>(null);

  useEffect(() => {
    if (!present) animationRef.current = null;
    const panel = panelRef.current;
    if (!present || !panel) return;
    if (open) setRetained(true);
    let disposed = false;
    const style = getComputedStyle(panel);
    const morph = kind === "popover" && triggerRef?.current;
    if (morph && !animationRef.current) {
      panel.style.transformOrigin = "center";
      const trigger = triggerRef.current;
      originRef.current = popoverOrigin(trigger.getBoundingClientRect(), panel.getBoundingClientRect(), parseFloat(getComputedStyle(trigger).borderRadius) || 0);
    }
    const hidden = morph && originRef.current ? originRef.current : { transform: hiddenTransforms[kind] };
    const radius = morph ? getComputedStyle(panel).getPropertyValue("--popover-radius").trim() || "18px" : style.borderRadius;
    const initial = animationRef.current || !open
      ? { opacity: style.opacity, transform: style.transform, filter: style.filter, borderRadius: style.borderRadius }
      : { opacity: morph ? 0.35 : 0, ...hidden, filter: hiddenFilters[kind] };
    const duration = morph ? open ? 520 : 260 : open ? 440 : 220;
    const frames: Keyframe[] = [initial, {
      opacity: open ? 1 : 0,
      ...(open ? { transform: "none", borderRadius: radius } : hidden),
      filter: open ? "none" : hiddenFilters[kind],
    }];
    if (morph && open) frames.splice(1, 0, { filter: "none", offset: 160 / duration });
    const animation = playMotion(panel, frames, { duration, fill: "both" });
    if (morph) Array.from(panel.children).forEach((child) => {
      if (!(child instanceof HTMLElement)) return;
      const childStyle = getComputedStyle(child);
      playMotion(child, [
        { opacity: animationRef.current || !open ? childStyle.opacity : 0, transform: animationRef.current || !open ? childStyle.transform : "translateY(-3px)" },
        { opacity: open ? 1 : 0, transform: open ? "none" : "translateY(-3px)" },
      ], { duration: open ? 240 : 140, delay: open ? 80 : 0, fill: "both" });
    });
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
      panel.getAnimations({ subtree: true }).forEach((item) => item.cancel());
      backdrop?.getAnimations().forEach((item) => item.cancel());
      if (!open) setRetained(false);
    };
    media.addEventListener("change", stop);
    // Keep the previous animation until the next effect can sample its visual state.
    return () => { disposed = true; media.removeEventListener("change", stop); };
  }, [open, present, kind, triggerRef]);

  useEffect(() => {
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    return () => {
      panel?.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
      backdrop?.getAnimations().forEach((animation) => animation.cancel());
    };
  }, [present]);

  return { present, panelRef, backdropRef, closing: !open };
}
