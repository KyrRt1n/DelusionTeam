import { describe, expect, it } from "vitest";

import { MealPlanHttpError } from "../features/mealPlan/mealPlanClient.js";
import { sampleListItem } from "../features/mealPlan/testPlan.js";
import { planTitle, savedPlansView } from "./SavedPlansPage.js";

const base = { isPending: false, isError: false, error: null, data: undefined };

describe("saved plans view (US-5.7)", () => {
  it("AC-US-5.7-02 shows the empty state for an empty own list", () => {
    expect(savedPlansView({ ...base, data: [] })).toBe("empty");
  });

  it("AC-US-5.7-01 shows the list when plans exist", () => {
    expect(savedPlansView({ ...base, data: [sampleListItem] })).toBe("list");
  });

  it("AC-US-5.7-03 asks to sign in on 401 instead of showing any plans", () => {
    expect(savedPlansView({ ...base, isError: true, error: new MealPlanHttpError(401, "AUTH_EXPIRED", "list") })).toBe("unauthorized");
  });

  it("distinguishes loading and other errors", () => {
    expect(savedPlansView({ ...base, isPending: true })).toBe("loading");
    expect(savedPlansView({ ...base, isError: true, error: new Error("offline") })).toBe("error");
  });
});

describe("plan title for the delete confirmation", () => {
  it("joins dish titles and names an empty plan neutrally", () => {
    expect(planTitle({ dishTitles: ["Омлет", "Гречка з куркою"] })).toBe("Омлет · Гречка з куркою");
    expect(planTitle({ dishTitles: [] })).toBe("План без страв");
  });
});
