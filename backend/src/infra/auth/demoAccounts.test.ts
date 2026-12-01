import { describe, expect, it } from "vitest";
import { DEMO_ACCOUNTS, demoLoginEnabled } from "./demoAccounts.js";

describe("demo accounts", () => {
  it("are enabled only by DEMO_LOGIN=true and never in production", () => {
    expect(demoLoginEnabled({ DEMO_LOGIN: "true" })).toBe(true);
    expect(demoLoginEnabled({ DEMO_LOGIN: "true", NODE_ENV: "production" })).toBe(false);
    expect(demoLoginEnabled({ DEMO_LOGIN: "1" })).toBe(false);
    expect(demoLoginEnabled({})).toBe(false);
  });

  it("have distinct fixed ids", () => {
    const ids = Object.values(DEMO_ACCOUNTS).map((account) => account.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
