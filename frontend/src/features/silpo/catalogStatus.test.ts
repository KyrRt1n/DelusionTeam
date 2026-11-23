import { describe, expect, it } from "vitest";
import { catalogBadge } from "./catalogStatus.js";

describe("catalog status badge", () => {
  it("offers to connect Silpo when the server supports it", () => {
    expect(catalogBadge({ configured: true, connected: false, expiresAt: null })).toMatchObject({ label: "Підключити Сільпо", connected: false });
  });
  it("shows a connected Silpo account", () => {
    expect(catalogBadge({ configured: true, connected: true, expiresAt: "2026-11-24T10:00:00.000Z" })).toMatchObject({ label: "Сільпо підключено", connected: true });
  });
  it("stays a demo catalog when Silpo is not configured or the status is unknown (signed out)", () => {
    expect(catalogBadge({ configured: false, connected: false, expiresAt: null }).label).toBe("Демо-каталог");
    expect(catalogBadge(undefined).label).toBe("Демо-каталог");
  });
});
