import { describe, expect, it } from "vitest";

import { portionButtonsState, portionNotice } from "./PortionControls.js";

const portion = (canMakeSmaller: boolean, canMakeLarger: boolean) => ({ portion: { scale: 1, canMakeSmaller, canMakeLarger } });

describe("portion controls state (US-5.8)", () => {
  it("AC-US-5.8-01 enables both directions inside the bounds", () => {
    expect(portionButtonsState(portion(true, true), false)).toEqual({ smallerDisabled: false, largerDisabled: false });
    expect(portionNotice(portion(true, true), false)).toBe("");
  });

  it("AC-US-5.8-02 disables a direction at its bound and says why", () => {
    expect(portionButtonsState(portion(false, true), false)).toEqual({ smallerDisabled: true, largerDisabled: false });
    expect(portionNotice(portion(false, true), false)).toBe("Це найменша доступна порція.");
    expect(portionButtonsState(portion(true, false), false)).toEqual({ smallerDisabled: false, largerDisabled: true });
    expect(portionNotice(portion(true, false), false)).toBe("Це найбільша доступна порція.");
  });

  it("AC-US-5.8-03 blocks both buttons while a recalculation is in flight", () => {
    expect(portionButtonsState(portion(true, true), true)).toEqual({ smallerDisabled: true, largerDisabled: true });
    expect(portionNotice(portion(true, true), true)).toContain("Перераховуємо");
  });
});
