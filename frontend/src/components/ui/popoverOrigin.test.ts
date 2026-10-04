import { describe, expect, it } from "vitest";
import { popoverOrigin } from "./popoverOrigin.js";

describe("popover trigger geometry", () => {
  it("begins at the trigger bounds even when the menu has another width and height", () => {
    const origin = popoverOrigin({ left: 300, top: 20, width: 120, height: 40 }, { left: 240, top: 68, width: 180, height: 160 }, 12);
    expect(origin?.transform).toBe("translate(30px, -108px) scale(0.6666666666666666, 0.25)");
    expect(origin?.borderRadius).toBe("18px / 48px");
  });
  it("supports a wide sorting button and compensates rounded corners", () => {
    expect(popoverOrigin({ left: 0, top: 0, width: 200, height: 50 }, { left: 0, top: 58, width: 200, height: 100 }, 15)).toEqual({ transform: "translate(0px, -83px) scale(1, 0.5)", borderRadius: "15px / 30px" });
  });
  it("falls back when a surface has no layout size", () => {
    expect(popoverOrigin({ left: 0, top: 0, width: 0, height: 40 }, { left: 0, top: 40, width: 200, height: 100 }, 12)).toBeNull();
  });
});
