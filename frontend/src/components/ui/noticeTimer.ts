export function noticeTimer(onExpire: () => void, duration = 5500) {
  let remaining = duration;
  let started = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  const pauses = new Set<string>();
  const pause = (reason = "interaction") => {
    pauses.add(reason);
    if (timer === null) return;
    clearTimeout(timer);
    timer = null;
    remaining = Math.max(0, remaining - (Date.now() - started));
  };
  const resume = (reason = "interaction") => {
    pauses.delete(reason);
    if (disposed || timer !== null || pauses.size > 0) return;
    started = Date.now();
    timer = setTimeout(() => { timer = null; disposed = true; onExpire(); }, remaining);
  };
  const cancel = () => { pause(); disposed = true; };
  resume();
  return { pause, resume, cancel };
}
