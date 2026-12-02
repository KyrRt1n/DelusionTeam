import { describe, expect, it } from "vitest";

import { getReviewSummary } from "./ReviewPage.js";

describe("review summaries", () => {
  it.each([
    [15, "15 хв"],
    [60, "До 1 години"],
    [240, "Без обмежень"],
  ])("keeps the selected cooking-time meaning for %i minutes", (maxMinutes, label) => {
    expect(getReviewSummary({ appliances: ["Плита"], budget: 250, maxMinutes }).timeLabel).toBe(label);
  });

  it("explains an incomplete budget instead of displaying NaN", () => {
    const summary = getReviewSummary({ appliances: ["Плита"], budget: Number.NaN, maxMinutes: 30 });
    expect(summary.budgetLabel).toBe("Уточніть бюджет");
    expect(summary.errors).toEqual(["Вкажіть бюджет, більший за 0 грн"]);
  });

  it("requires correction of missing appliances and invalid budgets", () => {
    const summary = getReviewSummary({ appliances: [], budget: 100_001, maxMinutes: 30 });
    expect(summary.errors).toEqual(["Оберіть хоча б один кухонний прилад", "Бюджет не може перевищувати 100 000 грн"]);
  });

  it("marks the cards that hold a blocking problem", () => {
    expect(getReviewSummary({ appliances: [], budget: Number.NaN, maxMinutes: 30, storeId: "" }).invalid).toEqual({ store: true, kitchen: true, budget: true });
    expect(getReviewSummary({ appliances: ["Плита"], budget: 250, maxMinutes: 30, storeId: "vasylkivska" }).invalid).toEqual({ store: false, kitchen: false, budget: false });
  });

  it("preserves valid budget formatting and allows the existing flow", () => {
    const summary = getReviewSummary({ appliances: ["Плита"], budget: 321, maxMinutes: 45 });
    expect(summary.budgetLabel).toBe("321 грн");
    expect(summary.errors).toEqual([]);
  });
});

describe("review store requirement", () => {
  it("asks to choose a store before planning when no branch is selected", () => {
    const summary = getReviewSummary({ appliances: ["Плита"], budget: 250, maxMinutes: 30, storeId: "" });
    expect(summary.storeMissing).toBe(true);
    expect(summary.errors).toEqual(["Оберіть магазин"]);
    expect(getReviewSummary({ appliances: ["Плита"], budget: 250, maxMinutes: 30, storeId: "vasylkivska" }).storeMissing).toBe(false);
  });
});
