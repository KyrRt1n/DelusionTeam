import { describe, expect, it, vi } from "vitest";

import { disconnectSilpo, getSilpoConnection, isSafeAuthorizeUrl, SilpoHttpError, silpoReturnNotice, startSilpoConnect } from "./silpoClient.js";
import { describeSilpoActionError, silpoCardView } from "./SilpoConnectionCard.js";

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("silpoClient", () => {
  it("reads the connection status and rejects malformed bodies", async () => {
    const status = { configured: true, connected: true, expiresAt: "2026-12-01T10:00:00.000Z" };
    const request = vi.fn().mockResolvedValue(reply(status));
    expect(await getSilpoConnection(request)).toEqual(status);
    expect(request).toHaveBeenCalledWith("/api/silpo/connection", { credentials: "include" });
    await expect(getSilpoConnection(vi.fn().mockResolvedValue(reply({ connected: "yes" })))).rejects.toThrow("Invalid Silpo connection response");
    await expect(getSilpoConnection(vi.fn().mockResolvedValue(reply({ error: { code: "AUTH_EXPIRED" } }, 401)))).rejects.toMatchObject({ status: 401 });
  });

  it("returns only an http(s) authorize URL to navigate to", async () => {
    const request = vi.fn().mockResolvedValue(reply({ authorizeUrl: "https://auth.example.test/authorize?x=1" }));
    expect(await startSilpoConnect(request)).toBe("https://auth.example.test/authorize?x=1");
    expect(request).toHaveBeenCalledWith("/api/silpo/connect", { method: "POST", credentials: "include" });
    expect(isSafeAuthorizeUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeAuthorizeUrl("/relative")).toBe(false);
    await expect(startSilpoConnect(vi.fn().mockResolvedValue(reply({ authorizeUrl: "javascript:alert(1)" })))).rejects.toThrow("Invalid Silpo connect response");
  });

  it("maps 503 from connect when linking is not configured", async () => {
    await expect(startSilpoConnect(vi.fn().mockResolvedValue(reply({ error: { code: "PROVIDER_UNAVAILABLE" } }, 503)))).rejects.toMatchObject({ status: 503, code: "PROVIDER_UNAVAILABLE" });
  });

  it("disconnects with DELETE and accepts 204", async () => {
    const request = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    await expect(disconnectSilpo(request)).resolves.toBeUndefined();
    expect(request).toHaveBeenCalledWith("/api/silpo/connection", { method: "DELETE", credentials: "include" });
    await expect(disconnectSilpo(vi.fn().mockResolvedValue(new Response("", { status: 500 })))).rejects.toBeInstanceOf(SilpoHttpError);
  });

  it("reads only the documented OAuth outcomes from the query string", () => {
    expect(silpoReturnNotice("?silpo=connected")).toBe("connected");
    expect(silpoReturnNotice("?silpo=error")).toBe("error");
    expect(silpoReturnNotice("?silpo=<script>")).toBeNull();
    expect(silpoReturnNotice("")).toBeNull();
  });
});

describe("Silpo card view", () => {
  const base = { isPending: false, isError: false, error: null, data: undefined };
  it("derives every card state", () => {
    expect(silpoCardView({ ...base, isPending: true })).toBe("loading");
    expect(silpoCardView({ ...base, isError: true, error: new SilpoHttpError(401, "AUTH_EXPIRED", "status") })).toBe("unauthorized");
    expect(silpoCardView({ ...base, isError: true, error: new Error("x") })).toBe("error");
    expect(silpoCardView({ ...base, data: { configured: false, connected: false, expiresAt: null } })).toBe("not_configured");
    expect(silpoCardView({ ...base, data: { configured: true, connected: true, expiresAt: null } })).toBe("connected");
    expect(silpoCardView({ ...base, data: { configured: true, connected: false, expiresAt: null } })).toBe("disconnected");
  });

  it("explains failed actions", () => {
    expect(describeSilpoActionError(new SilpoHttpError(503, "PROVIDER_UNAVAILABLE", "connect"))).toContain("не налаштовано");
    expect(describeSilpoActionError(new SilpoHttpError(401, null, "disconnect"))).toContain("Увійдіть");
    expect(describeSilpoActionError(new Error("x"))).toContain("Спробуйте ще раз");
  });
});
