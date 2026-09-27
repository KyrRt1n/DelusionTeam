import { describe, expect, it, vi } from "vitest";

import { getPreferences, initialProfile, savePreferences } from "./preferencesClient.js";

const userProfile = {
  ...initialProfile,
  userId: "11111111-1111-4111-8111-111111111111",
  updatedAt: "2026-09-27T12:00:00.000Z",
};

describe("preferences client", () => {
  it("loads a validated profile using the session cookie", async () => {
    const request = vi.fn(async () => new Response(JSON.stringify(userProfile), { status: 200 }));
    await expect(getPreferences(request)).resolves.toEqual({ status: "ready", profile: userProfile });
    expect(request).toHaveBeenCalledWith("/api/preferences", { credentials: "include" });
  });

  it("recognizes only PROFILE_NOT_FOUND as the first-profile state", async () => {
    const missing = vi.fn(async () => new Response(JSON.stringify({ error: { code: "PROFILE_NOT_FOUND" } }), { status: 404 }));
    await expect(getPreferences(missing)).resolves.toEqual({ status: "missing" });
    const unrelated = vi.fn(async () => new Response(JSON.stringify({ error: { code: "OTHER" } }), { status: 404 }));
    await expect(getPreferences(unrelated)).rejects.toThrow("Unable to load preferences (404)");
  });

  it("keeps authorization and backend failures separate", async () => {
    const anonymous = vi.fn(async () => new Response(null, { status: 401 }));
    await expect(getPreferences(anonymous)).resolves.toEqual({ status: "unauthorized" });
    const failure = vi.fn(async () => new Response(null, { status: 503 }));
    await expect(getPreferences(failure)).rejects.toThrow("Unable to load preferences (503)");
  });

  it("rejects malformed successful profiles", async () => {
    const request = vi.fn(async () => new Response(JSON.stringify({ ...userProfile, appliances: "stove" }), { status: 200 }));
    await expect(getPreferences(request)).rejects.toThrow("Invalid preferences response");
  });

  it("saves the complete profile without accepting the client userId", async () => {
    const request = vi.fn(async () => new Response(JSON.stringify(userProfile), { status: 200 }));
    await expect(savePreferences(userProfile, request)).resolves.toEqual(userProfile);
    expect(request).toHaveBeenCalledWith("/api/preferences", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(initialProfile),
    });
  });

  it("does not report a rejected save as success", async () => {
    const request = vi.fn(async () => new Response(null, { status: 400 }));
    await expect(savePreferences(initialProfile, request)).rejects.toThrow("Unable to save preferences (400)");
  });

  it("rejects a successful response with an unknown contract enum", async () => {
    const request = vi.fn(async () => new Response(JSON.stringify({ ...userProfile, goal: "unknown" }), { status: 200 }));
    await expect(getPreferences(request)).rejects.toThrow("Invalid preferences response");
  });
});
