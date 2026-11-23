import { describe, expect, it } from "vitest";

import { catalogErrorMessage } from "./catalogErrors.js";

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
});
