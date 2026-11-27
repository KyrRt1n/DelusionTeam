import { describe, expect, it } from "vitest";

import { addMealPlanExclusion, validateMealPlanConditions } from "./validation.js";

describe("validateMealPlanConditions", () => {
  it("accepts a valid kitchen and budget", () => {
    expect(validateMealPlanConditions({ appliances: ["Плита"], budget: 250 })).toEqual({});
  });

  it("requires at least one appliance and a positive budget", () => {
    expect(validateMealPlanConditions({ appliances: [], budget: 0 })).toEqual({
      appliances: "Оберіть хоча б один кухонний прилад",
      budget: "Вкажіть бюджет, більший за 0 грн",
    });
  });

  it("rejects a budget outside the API contract range", () => {
    expect(validateMealPlanConditions({ appliances: ["Плита"], budget: 100_001 })).toEqual({
      budget: "Бюджет не може перевищувати 100 000 грн",
    });
  });

  it("accepts exact kopecks and rejects fractions that cannot be stored", () => {
    expect(validateMealPlanConditions({ appliances: ["Плита"], budget: 321.23 })).toEqual({});
    expect(validateMealPlanConditions({ appliances: ["Плита"], budget: 321.234 }).budget).toBe("Вкажіть бюджет з точністю до копійок");
  });

  it("adds one trimmed food exclusion without splitting or duplicating it", () => {
    expect(addMealPlanExclusion(["Гриби"], " Оливки, фаршировані перцем ")).toEqual({ value: ["Гриби", "Оливки, фаршировані перцем"], error: "" });
    expect(addMealPlanExclusion(["Гриби"], "гриби")).toEqual({ value: ["Гриби"], error: "Цей інгредієнт уже додано" });
  });
});
