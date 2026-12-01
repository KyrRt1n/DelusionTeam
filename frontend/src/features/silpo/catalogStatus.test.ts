import { describe, expect, it } from "vitest";
import { catalogBadge, isSilpoLinkLost } from "./catalogStatus.js";
import { rememberSilpoConnected, wasSilpoConnected } from "./connectionMemory.js";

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
  it("asks to reconnect when a link known in this browser was dropped by the server", () => {
    const dropped = { configured: true, connected: false, expiresAt: null };
    expect(catalogBadge(dropped, true)).toMatchObject({ label: "Перепідключити Сільпо", lost: true, connected: false });
    expect(isSilpoLinkLost(dropped, false)).toBe(false);
    expect(isSilpoLinkLost({ configured: false, connected: false, expiresAt: null }, true)).toBe(false);
    expect(isSilpoLinkLost(undefined, true)).toBe(false);
  });
});

describe("Silpo connection memory", () => {
  const memory = () => {
    const values = new Map<string, string>();
    return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value), removeItem: (key: string) => void values.delete(key) };
  };

  it("remembers a link until the user disconnects", () => {
    const store = memory();
    expect(wasSilpoConnected(store)).toBe(false);
    rememberSilpoConnected(true, store);
    expect(wasSilpoConnected(store)).toBe(true);
    rememberSilpoConnected(false, store);
    expect(wasSilpoConnected(store)).toBe(false);
  });

  it("treats unavailable or throwing storage as never linked", () => {
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => undefined };
    expect(wasSilpoConnected(null)).toBe(false);
    expect(wasSilpoConnected(broken)).toBe(false);
    expect(() => rememberSilpoConnected(true, broken)).not.toThrow();
  });
});

describe("catalogBadge while the status is loading", () => {
  it("keeps showing Silpo for a browser that had it linked, instead of flashing the demo catalog", () => {
    expect(catalogBadge(undefined, true, true)).toMatchObject({ label: "Сільпо підключено", connected: true });
  });

  it("shows a neutral label otherwise", () => {
    expect(catalogBadge(undefined, false, true)).toMatchObject({ label: "Каталог…", connected: false });
  });

  it("uses the real status as soon as it is known", () => {
    expect(catalogBadge({ configured: true, connected: false, expiresAt: null }, true, true).label).toBe("Перепідключити Сільпо");
    expect(catalogBadge(undefined, false, false).label).toBe("Демо-каталог");
  });
});
