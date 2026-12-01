import { describe, expect, it } from "vitest";

import { kcalFromMacros, validateExclusionCandidate, validateNutritionOverride, validatePreferences, validateProfile } from "./validation.js";

describe("preference validation", () => {
  it("validates required kitchen preferences", () => {
    expect(validatePreferences({ appliances: [], budget: 0 })).toEqual({
      appliances: "Оберіть хоча б один кухонний прилад",
      budget: "Вкажіть бюджет, більший за 0 грн",
    });
    expect(validatePreferences({ appliances: ["Плита"], budget: 250 })).toEqual({});
  });

  it("rejects empty, duplicate, and overly long exclusions", () => {
    expect(validateExclusionCandidate("", ["Гриби"])).toBe("Введіть назву інгредієнта");
    expect(validateExclusionCandidate("гриби", ["Гриби"])).toBe("Цей інгредієнт уже додано");
    expect(validateExclusionCandidate("а".repeat(41), [])).toBe("Назва має містити не більше 40 символів");
  });

  it("uses the documented anthropometric ranges", () => {
    expect(validateProfile({ age: 13, height: 99, weight: 301 })).toEqual({
      age: "Вкажіть цілий вік від 14 до 100 років",
      height: "Вкажіть зріст від 100 до 250 см",
      weight: "Вкажіть вагу від 30 до 300 кг",
    });
    expect(validateProfile({ age: 25, height: 180, weight: 73 })).toEqual({});
  });

  it("AC-US-3.5-02 accepts the boundaries of manual targets and rejects values outside or non-numeric", () => {
    expect(validateNutritionOverride({ kcal: 800, proteinG: 0, fatG: 0, carbsG: 0 })).toEqual({});
    expect(validateNutritionOverride({ kcal: 6000, proteinG: 500, fatG: 400, carbsG: 900 })).toEqual({});
    expect(validateNutritionOverride({ kcal: 799, proteinG: 501, fatG: -1, carbsG: Number.NaN })).toEqual({
      kcal: "Вкажіть калорії від 800 до 6000 ккал",
      proteinG: "Вкажіть білки від 0 до 500 г",
      fatG: "Вкажіть жири від 0 до 400 г",
      carbsG: "Вкажіть вуглеводи від 0 до 900 г",
    });
  });

  it("derives calories from macros with 4/9/4 kcal per gram", () => {
    expect(kcalFromMacros({ proteinG: 120, fatG: 60, carbsG: 245 })).toBe(2000);
  });
});
