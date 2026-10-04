import { AppIcon } from "./AppIcon.js";
import { useEffect, useRef } from "react";

import GlassSurface from "./GlassSurface.js";
import { noticeTimer } from "./noticeTimer.js";
import { useAnimatedPresence } from "./useAnimatedPresence.js";

type SuccessToastProps = { open: boolean; message: string; onDismiss: () => void };

export default function SuccessToast({ open, message, onDismiss }: SuccessToastProps) {
  const presence = useAnimatedPresence<HTMLDivElement>(open, "toast");
  const timerRef = useRef<ReturnType<typeof noticeTimer> | null>(null);
  useEffect(() => {
    if (!open) return;
    const timer = noticeTimer(onDismiss);
    timerRef.current = timer;
    return () => { timer.cancel(); timerRef.current = null; };
  }, [open, onDismiss]);
  if (!presence.present) return null;
  return (
    <div ref={presence.panelRef} className="success-toast" role="status" aria-live="polite" aria-atomic="true" aria-hidden={!open} data-closing={presence.closing || undefined}
      onMouseEnter={() => timerRef.current?.pause("hover")} onMouseLeave={() => timerRef.current?.resume("hover")}
      onFocusCapture={() => timerRef.current?.pause("focus")} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) timerRef.current?.resume("focus"); }}
      onKeyDown={(event) => { if (event.key === "Escape") onDismiss(); }}>
      <GlassSurface className="success-toast-glass" blur={10}>
        <svg className="success-toast-check" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" /><path d="m9 16 5 5 9-10" pathLength="1" /></svg>
        <strong>{message}</strong>
        <button type="button" className="success-toast-close" aria-label="Закрити сповіщення" onClick={onDismiss}><AppIcon name="close" size={18} /></button>
      </GlassSurface>
    </div>
  );
}
