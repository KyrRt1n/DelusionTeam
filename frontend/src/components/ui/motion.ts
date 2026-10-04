const runningAnimations = new WeakMap<HTMLElement, Animation>();

export const motionEase = "cubic-bezier(0.22, 1, 0.36, 1)";

export function prefersReducedMotion() {
  return typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function playMotion(element: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
  runningAnimations.get(element)?.cancel();
  if (prefersReducedMotion() || typeof element.animate !== "function") return null;

  const animation = element.animate(keyframes, { easing: motionEase, ...options });
  runningAnimations.set(element, animation);
  // Cancelling an interrupted animation rejects finished; this is a normal interaction.
  void animation.finished.catch(() => undefined).then(() => {
    if (runningAnimations.get(element) === animation && options.fill !== "both" && options.fill !== "forwards") runningAnimations.delete(element);
  });
  return animation;
}
