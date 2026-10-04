import { afterEach, describe, expect, it, vi } from "vitest";

import { playMotion } from "./motion.js";

function browser(reduced = false) {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reduced }) });
}

function animation() {
  let resolve = () => {};
  let reject = (_error: Error) => {};
  const finished = new Promise<void>((done, fail) => { resolve = done; reject = fail; });
  const cancel = vi.fn(() => reject(new Error("Animation cancelled")));
  return { value: { finished, cancel } as unknown as Animation, resolve, cancel };
}

afterEach(() => vi.unstubAllGlobals());

describe("native interface motion", () => {
  it("skips effects when the user requests reduced motion", () => {
    browser(true);
    const animate = vi.fn();
    expect(playMotion({ animate } as unknown as HTMLElement, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 })).toBeNull();
    expect(animate).not.toHaveBeenCalled();
  });

  it("keeps controls usable when animation APIs are unavailable", () => {
    browser();
    expect(playMotion({} as HTMLElement, [{ opacity: 1 }], { duration: 300 })).toBeNull();
  });

  it("cancels interrupted effects without clearing a newer animation", async () => {
    browser();
    const first = animation();
    const second = animation();
    const third = animation();
    const animate = vi.fn().mockReturnValueOnce(first.value).mockReturnValueOnce(second.value).mockReturnValueOnce(third.value);
    const element = { animate } as unknown as HTMLElement;
    playMotion(element, [{ scale: "1" }], { duration: 300 });
    playMotion(element, [{ scale: "1" }], { duration: 300 });
    expect(first.cancel).toHaveBeenCalledOnce();
    await first.value.finished.catch(() => undefined);
    await Promise.resolve();
    playMotion(element, [{ scale: "1" }], { duration: 300 });
    expect(second.cancel).toHaveBeenCalledOnce();
    third.resolve();
  });

  it("cancels an existing effect when reduced motion is enabled", () => {
    browser();
    const active = animation();
    const animate = vi.fn().mockReturnValue(active.value);
    const element = { animate } as unknown as HTMLElement;
    playMotion(element, [{ opacity: 1 }], { duration: 300 });
    browser(true);
    expect(playMotion(element, [{ opacity: 1 }], { duration: 300 })).toBeNull();
    expect(active.cancel).toHaveBeenCalledOnce();
    expect(animate).toHaveBeenCalledOnce();
  });

  it("replaces completed overlay effects instead of stacking retained fills", async () => {
    browser();
    const first = animation();
    const second = animation();
    const animate = vi.fn().mockReturnValueOnce(first.value).mockReturnValueOnce(second.value);
    const element = { animate } as unknown as HTMLElement;
    playMotion(element, [{ opacity: 1 }], { duration: 300, fill: "both" });
    first.resolve();
    await first.value.finished;
    await Promise.resolve();
    playMotion(element, [{ opacity: 0 }], { duration: 190, fill: "both" });
    expect(first.cancel).toHaveBeenCalledOnce();
    second.resolve();
  });
});
