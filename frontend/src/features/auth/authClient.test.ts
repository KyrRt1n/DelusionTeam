import { describe, expect, it, vi } from "vitest";

import { demoLogin, getAuthMethods, getCurrentUser, logout } from "./authClient.js";

describe("auth client", () => {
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

  it("reads the available sign-in methods and rejects malformed answers", async () => {
    const ok = vi.fn(async () => new Response(JSON.stringify({ github: false, demo: true }), { status: 200 }));
    await expect(getAuthMethods(ok)).resolves.toEqual({ github: false, demo: true });
    expect(ok).toHaveBeenCalledWith("/api/auth/options", { credentials: "include" });
    const bad = vi.fn(async () => new Response(JSON.stringify({ github: "yes" }), { status: 200 }));
    await expect(getAuthMethods(bad)).rejects.toThrow("Invalid sign-in options response");
  });

  it("signs in a demo account with a strict JSON body", async () => {
    const request = vi.fn(async () => new Response(JSON.stringify({ id: "d1", displayName: "Демо-студент" }), { status: 200 }));
    await expect(demoLogin("student", request)).resolves.toEqual({ id: "d1", displayName: "Демо-студент" });
    expect(request).toHaveBeenCalledWith("/api/auth/demo", {
      method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ account: "student" }),
    });
    await expect(demoLogin("athlete", vi.fn(async () => new Response(null, { status: 503 })))).rejects.toThrow("Demo sign-in failed");
  });
});
