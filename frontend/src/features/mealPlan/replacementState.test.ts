import { describe, expect, it } from "vitest";

import { initialReplacementState, replacementReducer } from "./replacementState.js";

describe("replacement selection", () => {
  it("keeps the original basket while previewing an alternative", () => {
    const preview = replacementReducer(initialReplacementState, { type: "select", id: "organic" });
    expect(preview.appliedId).toBeNull();
    expect(replacementReducer(preview, { type: "apply" }).appliedId).toBe("organic");
  });

  it("keeps an applied replacement when a second preview is abandoned", () => {
    const applied = replacementReducer(initialReplacementState, { type: "apply" });
    const preview = replacementReducer(applied, { type: "select", id: "thigh" });
    expect(preview.selectedId).toBe("thigh");
    expect(preview.appliedId).toBe("turkey");
    expect(applied.appliedId).toBe("turkey");
  });

  it("commits the second choice only on apply", () => {
    const applied = replacementReducer(initialReplacementState, { type: "apply" });
    const preview = replacementReducer(applied, { type: "select", id: "thigh" });
    expect(replacementReducer(preview, { type: "apply" }).appliedId).toBe("thigh");
  });

  it("clears both preview and applied replacement for a new plan", () => {
    const preview = replacementReducer(initialReplacementState, { type: "select", id: "organic" });
    const applied = replacementReducer(preview, { type: "apply" });
    expect(replacementReducer(applied, { type: "reset" })).toEqual(initialReplacementState);
  });
});
