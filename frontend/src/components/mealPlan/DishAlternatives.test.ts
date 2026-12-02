import { describe, expect, it } from "vitest";

import { MealPlanHttpError } from "../../features/mealPlan/mealPlanClient.js";
import { alternativesErrorMessage, replaceErrorMessage } from "./DishAlternatives.js";

describe("dish alternatives errors (US-5.1)", () => {
  it("does not talk about a replacement when loading the alternatives fails", () => {
    expect(alternativesErrorMessage(new Error("offline"))).toBe("Не вдалося знайти інші страви. Спробуйте ще раз.");
    expect(alternativesErrorMessage(new MealPlanHttpError(404, "PROFILE_NOT_FOUND", "load alternatives of"))).not.toContain("замінити");
  });

  it("asks to sign in again on 401 when loading or replacing", () => {
    const expired = new MealPlanHttpError(401, "AUTH_EXPIRED", "load alternatives of");
    expect(alternativesErrorMessage(expired)).toContain("Увійдіть через GitHub");
    expect(replaceErrorMessage(new MealPlanHttpError(401, "AUTH_EXPIRED", "replace dish of"))).toContain("Увійдіть через GitHub");
  });

  it("keeps the replacement-specific texts", () => {
    expect(replaceErrorMessage(new MealPlanHttpError(409, "CONFLICT", "replace dish of"))).toBe("План щойно змінився. Спробуйте ще раз.");
    expect(replaceErrorMessage(new Error("x"))).toBe("Не вдалося замінити страву. План не змінено.");
  });
});
