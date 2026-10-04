import { describe, expect, it, vi } from "vitest";
import { shouldTransitionPhoto, transitionPhotoNavigation, type PhotoTransitionDocument } from "./photoTransition.js";

const activation = { button: 0, defaultPrevented: false, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };

describe("photo navigation", () => {
  it("animates ordinary activation while preserving browser link gestures", () => {
    expect(shouldTransitionPhoto(activation, undefined, false, false, true)).toBe(true);
    for (const key of ["metaKey", "ctrlKey", "shiftKey", "altKey", "defaultPrevented"] as const) {
      expect(shouldTransitionPhoto({ ...activation, [key]: true }, undefined, false, false, true)).toBe(false);
    }
    expect(shouldTransitionPhoto({ ...activation, button: 1 }, undefined, false, false, true)).toBe(false);
    expect(shouldTransitionPhoto(activation, "_blank", false, false, true)).toBe(false);
    expect(shouldTransitionPhoto(activation, undefined, true, false, true)).toBe(false);
    expect(shouldTransitionPhoto(activation, undefined, false, true, true)).toBe(false);
    expect(shouldTransitionPhoto(activation, undefined, false, false, false)).toBe(false);
  });

  it("navigates without the native API", () => {
    const update = vi.fn();
    transitionPhotoNavigation({ documentElement: { classList: { add: vi.fn(), remove: vi.fn() } }, querySelectorAll: () => [] }, update);
    expect(update).toHaveBeenCalledOnce();
  });

  it("decodes the destination photo and cleans up even if the transition or image fails", async () => {
    const update = vi.fn();
    const remove = vi.fn();
    const decode = vi.fn().mockRejectedValue(new Error("Unavailable image"));
    const doc: PhotoTransitionDocument = {
      documentElement: { classList: { add: vi.fn(), remove } }, querySelectorAll: () => [{ decode }],
      startViewTransition: (callback) => {
        const finished = callback().then(() => { throw new Error("Animation skipped"); });
        return { ready: Promise.reject(new Error("Unsupported snapshot")), finished };
      },
    };
    transitionPhotoNavigation(doc, update);
    await vi.waitFor(() => expect(remove).toHaveBeenCalledWith("photo-navigation"));
    expect(update).toHaveBeenCalledOnce();
    expect(decode).toHaveBeenCalledOnce();
  });

  it("preserves navigation when starting the animation throws", () => {
    const update = vi.fn();
    const remove = vi.fn();
    transitionPhotoNavigation({ documentElement: { classList: { add: vi.fn(), remove } }, querySelectorAll: () => [], startViewTransition: () => { throw new Error("Not available"); } }, update);
    expect(update).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledOnce();
  });
});
