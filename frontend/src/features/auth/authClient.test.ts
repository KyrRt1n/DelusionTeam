import { describe, expect, it, vi } from "vitest";

import { consumePlanningSignIn, getCurrentUser, logout, rememberPlanningSignIn } from "./authClient.js";

describe("auth client", () => {
  it("resumes planning once and expires abandoned sign-in attempts", () => {
    const entries = new Map<string, string>();
    vi.stubGlobal("window", { sessionStorage: {
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => entries.set(key, value),
      removeItem: (key: string) => entries.delete(key),
    } });
    vi.useFakeTimers();
    try {
      expect(consumePlanningSignIn()).toBe(false);
      rememberPlanningSignIn();
      expect(consumePlanningSignIn()).toBe(true);
      expect(consumePlanningSignIn()).toBe(false);

      rememberPlanningSignIn();
      vi.setSystemTime(Date.now() + 11 * 60 * 1000);
      expect(consumePlanningSignIn()).toBe(false);
      expect(entries.size).toBe(0);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it("returns the authenticated user with cookie credentials", async () => {
    const request = vi.fn(async () => new Response(
      JSON.stringify({ id: "user-1", displayName: "Михайло" }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    ));

    await expect(getCurrentUser(request)).resolves.toEqual({ id: "user-1", displayName: "Михайло" });
    expect(request).toHaveBeenCalledWith("/api/auth/me", { credentials: "include" });
  });

  it("treats a 401 response as an anonymous user", async () => {
    const request = vi.fn(async () => new Response(null, { status: 401 }));

    await expect(getCurrentUser(request)).resolves.toBeNull();
  });

  it("reports backend failures instead of treating them as an anonymous user", async () => {
    const request = vi.fn(async () => new Response(null, { status: 500 }));

    await expect(getCurrentUser(request)).rejects.toThrow("Unable to load the current user");
  });

  it("rejects malformed successful responses", async () => {
    const request = vi.fn(async () => new Response(
      JSON.stringify({ id: "user-1" }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    ));

    await expect(getCurrentUser(request)).rejects.toThrow("Invalid current-user response");
  });

  it("posts logout with cookie credentials", async () => {
    const request = vi.fn(async () => new Response(null, { status: 204 }));

    await expect(logout(request)).resolves.toBeUndefined();
    expect(request).toHaveBeenCalledWith("/api/auth/logout", {
      method: "POST",
      credentials: "include",
    });
  });
});
