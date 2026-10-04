import { afterEach, describe, expect, it, vi } from "vitest";
import { noticeTimer } from "./noticeTimer.js";

afterEach(() => vi.useRealTimers());
describe("success notice lifetime", () => {
  it("dismisses after 5.5 seconds and fires only once", () => {
    vi.useFakeTimers();
    const dismiss = vi.fn();
    const timer = noticeTimer(dismiss);
    vi.advanceTimersByTime(5499);
    expect(dismiss).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(dismiss).toHaveBeenCalledOnce();
    timer.resume();
    vi.advanceTimersByTime(6000);
    expect(dismiss).toHaveBeenCalledOnce();
  });
  it("pauses for hover or keyboard focus and resumes the remaining time", () => {
    vi.useFakeTimers();
    const dismiss = vi.fn();
    const timer = noticeTimer(dismiss);
    vi.advanceTimersByTime(2000);
    timer.pause();
    timer.pause();
    vi.advanceTimersByTime(10000);
    expect(dismiss).not.toHaveBeenCalled();
    timer.resume();
    timer.resume();
    vi.advanceTimersByTime(3499);
    expect(dismiss).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(dismiss).toHaveBeenCalledOnce();
  });
  it.each([["hover", "focus"], ["focus", "hover"]])("waits for both %s and %s to end", (first, second) => {
    vi.useFakeTimers();
    const dismiss = vi.fn();
    const timer = noticeTimer(dismiss);
    vi.advanceTimersByTime(1000);
    timer.pause(first);
    timer.pause(second);
    timer.resume(first);
    vi.advanceTimersByTime(10000);
    expect(dismiss).not.toHaveBeenCalled();
    timer.resume(second);
    vi.advanceTimersByTime(4500);
    expect(dismiss).toHaveBeenCalledOnce();
  });

  it("cancels timers on close or replacement and cannot restart a disposed notice", () => {
    vi.useFakeTimers();
    const dismiss = vi.fn();
    const timer = noticeTimer(dismiss);
    timer.cancel();
    timer.resume();
    vi.advanceTimersByTime(6000);
    expect(dismiss).not.toHaveBeenCalled();
  });
});
