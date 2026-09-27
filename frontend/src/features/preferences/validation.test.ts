import { describe, expect, it } from "vitest";

import { validateExclusionCandidate, validatePreferences, validateProfile } from "./validation.js";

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
    expect(validateProfile({ age: 13, height: 99, weight: 301, calories: 0 })).toEqual({
      age: "Вкажіть цілий вік від 14 до 100 років",
      height: "Вкажіть зріст від 100 до 250 см",
      weight: "Вкажіть вагу від 30 до 300 кг",
      calories: "Калорійність має бути більшою за 0",
    });
    expect(validateProfile({ age: 25, height: 180, weight: 73, calories: "" })).toEqual({});
  });
});
