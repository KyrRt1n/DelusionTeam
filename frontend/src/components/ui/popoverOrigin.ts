type Rectangle = { left: number; top: number; width: number; height: number };

export function popoverOrigin(trigger: Rectangle, panel: Rectangle, radius: number) {
  if (panel.width <= 0 || panel.height <= 0 || trigger.width <= 0 || trigger.height <= 0) return null;
  const scaleX = trigger.width / panel.width;
  const scaleY = trigger.height / panel.height;
  const dx = trigger.left + trigger.width / 2 - panel.left - panel.width / 2;
  const dy = trigger.top + trigger.height / 2 - panel.top - panel.height / 2;
  const r = Math.max(0, radius);
  return { transform: `translate(${dx}px, ${dy}px) scale(${scaleX}, ${scaleY})`, borderRadius: `${r / scaleX}px / ${r / scaleY}px` };
}
