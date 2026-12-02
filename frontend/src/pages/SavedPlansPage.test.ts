import { describe, expect, it } from "vitest";

import { MealPlanHttpError } from "../features/mealPlan/mealPlanClient.js";
import { sampleListItem } from "../features/mealPlan/testPlan.js";
import { planTitle, savedPlanPricesDate, savedPlansView, savedPlanStalePricesTitle, savedPlanTotalNote } from "./SavedPlansPage.js";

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

  it("keeps the loaded list when a background refetch fails, but still asks to sign in on 401", () => {
    expect(savedPlansView({ ...base, isError: true, error: new MealPlanHttpError(500, "INTERNAL_ERROR", "list"), data: [sampleListItem] })).toBe("list");
    expect(savedPlansView({ ...base, isError: true, error: new MealPlanHttpError(401, "AUTH_EXPIRED", "list"), data: [sampleListItem] })).toBe("unauthorized");
  });
});

describe("saved plan card", () => {
  it("dates prices by creation: a resize bumps updatedAt without re-reading prices", () => {
    const resized = { ...sampleListItem, createdAt: "2026-11-02T10:00:00.000Z", updatedAt: "2026-11-05T10:00:00.000Z" };
    expect(savedPlanPricesDate(resized)).toBe("2026-11-02T10:00:00.000Z");
  });

  it("shows the stale-prices badge for old prices even after a fresh resize, dated by createdAt", () => {
    const now = Date.parse("2026-11-05T12:00:00.000Z");
    const real = { ...sampleListItem.catalog, isDemoData: false };
    const resized = { ...sampleListItem, catalog: real, createdAt: "2026-10-01T10:00:00.000Z", updatedAt: "2026-11-05T11:00:00.000Z" };
    const title = savedPlanStalePricesTitle(resized, now);
    expect(title).not.toBeNull();
    const untouched = { ...resized, updatedAt: resized.createdAt };
    expect(title).toBe(savedPlanStalePricesTitle(untouched, now));
    const freshPrices = { ...resized, createdAt: "2026-11-05T11:00:00.000Z", updatedAt: "2026-10-01T10:00:00.000Z" };
    expect(savedPlanStalePricesTitle(freshPrices, now)).toBeNull();
    expect(savedPlanStalePricesTitle({ ...resized, catalog: { ...real, isDemoData: true } }, now)).toBeNull();
  });

  it("never claims a remainder (the list may be incomplete) and names an overrun", () => {
    expect(savedPlanTotalNote({ budget: 250, totalPrice: 150 })).toBeNull();
    expect(savedPlanTotalNote({ budget: 150, totalPrice: 178 })).toMatch(/^більше за бюджет на 28,00/);
  });
});

describe("plan title for the delete confirmation", () => {
  it("joins dish titles and names an empty plan neutrally", () => {
    expect(planTitle({ dishTitles: ["Омлет", "Гречка з куркою"] })).toBe("Омлет · Гречка з куркою");
    expect(planTitle({ dishTitles: [] })).toBe("План без страв");
  });
});
