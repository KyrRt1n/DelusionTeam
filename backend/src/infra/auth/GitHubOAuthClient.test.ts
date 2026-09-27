import { describe, expect, it, vi } from "vitest";
import { GitHubOAuthClient } from "./GitHubOAuthClient.js";

describe("GitHubOAuthClient", () => {
  it("exchanges the authorization code and reads the GitHub identity", async () => {
    const request = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: "secret-token" }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 12345, login: "artem", name: null }) });
    const client = new GitHubOAuthClient(request as typeof fetch);

    await expect(client.getIdentity("code", "verifier", "client-id", "client-secret", "http://localhost/callback"))
      .resolves.toEqual({ id: "12345", displayName: "artem" });
    expect(request.mock.calls[0]?.[0]).toBe("https://github.com/login/oauth/access_token");
    expect(request.mock.calls[0]?.[1]?.body.toString()).toContain("code_verifier=verifier");
    expect(request.mock.calls[1]?.[0]).toBe("https://api.github.com/user");
    expect(request.mock.calls[1]?.[1]?.headers.Authorization).toBe("Bearer secret-token");
  });
});
