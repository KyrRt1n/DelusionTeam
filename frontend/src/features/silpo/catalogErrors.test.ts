import { describe, expect, it } from "vitest";

import { MealPlanHttpError } from "../mealPlan/mealPlanClient.js";
import { catalogErrorMessage, needsSilpoReconnect } from "./catalogErrors.js";

describe("catalog error wording", () => {
  it("explains an unavailable catalog and says whether previous data was kept", () => {
    expect(catalogErrorMessage(424)).toBe("Каталог магазину тимчасово недоступний. Спробуйте за хвилину.");
    expect(catalogErrorMessage(424, true)).toContain("Попередні дані збережено");
  });

  it("asks to wait after the rate limit and ignores other statuses", () => {
    expect(catalogErrorMessage(429)).toContain("Забагато запитів");
    expect(catalogErrorMessage(500)).toBeNull();
    expect(catalogErrorMessage(401)).toBeNull();
  });

  it("asks to reconnect only for a Silpo plan with a confirmed disconnected account", () => {
    const unavailable = new MealPlanHttpError(424, "PROVIDER_UNAVAILABLE", "replace");
    const silpo = { provider: "silpo", isDemoData: false } as const;
    const disconnected = { configured: true, connected: false, expiresAt: null };
    expect(needsSilpoReconnect(unavailable, silpo, disconnected)).toBe(true);
    expect(needsSilpoReconnect(unavailable, silpo, { ...disconnected, connected: true })).toBe(false);
    expect(needsSilpoReconnect(unavailable, silpo, { ...disconnected, configured: false })).toBe(false);
    expect(needsSilpoReconnect(unavailable, silpo, undefined)).toBe(false);
    expect(needsSilpoReconnect(unavailable, { provider: "mock", isDemoData: true }, disconnected)).toBe(false);
    expect(needsSilpoReconnect(new MealPlanHttpError(429, "RATE_LIMITED", "replace"), silpo, disconnected)).toBe(false);
  });
});
