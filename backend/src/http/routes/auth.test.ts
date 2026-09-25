import Fastify from "fastify";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { OAuthUserStore } from "../../infra/db/PrismaOAuthUserStore.js";
import { authRoutes, type AuthOptions } from "./auth.js";

const user = { id: "3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d", displayName: "Artem" };
const getIdentity = vi.fn().mockResolvedValue({ id: "12345", displayName: "Artem" });
const upsertGitHubUser = vi.fn().mockResolvedValue(user);
const findById = vi.fn().mockResolvedValue(user);
const users: OAuthUserStore = { upsertGitHubUser, findById };
const auth: AuthOptions = {
  client: { getIdentity },
  users,
  clientId: "test-client",
  clientSecret: "test-secret",
  callbackUrl: "http://localhost:3000/api/auth/github/callback",
  frontendUrl: "http://localhost:5173/",
  sessionSecret: "test-secret-with-at-least-thirty-two-characters",
};
const app = Fastify();
app.register(authRoutes, { auth });

afterAll(async () => app.close());

describe("GitHub sign-in", () => {
  it("fails closed when OAuth is not configured", async () => {
    const unconfigured = Fastify();
    unconfigured.register(authRoutes, { auth: null });
    const login = await unconfigured.inject("/api/auth/github");
    const current = await unconfigured.inject("/api/auth/me");
    expect(login.statusCode).toBe(503);
    expect(current.statusCode).toBe(401);
    await unconfigured.close();
  });

  it("requires the original state, creates a signed session, and supports logout", async () => {
    const start = await app.inject("/api/auth/github");
    expect(start.statusCode).toBe(302);
    const redirect = new URL(start.headers.location as string);
    expect(redirect.origin).toBe("https://github.com");
    expect(redirect.searchParams.get("code_challenge_method")).toBe("S256");
    const state = redirect.searchParams.get("state");
    const oauthCookie = (start.headers["set-cookie"] as string).split(";")[0];

    const invalid = await app.inject({
      url: "/api/auth/github/callback?code=temporary-code&state=wrong",
      headers: { cookie: oauthCookie },
    });
    expect(invalid.statusCode).toBe(400);
    expect(getIdentity).not.toHaveBeenCalled();

    const callback = await app.inject({
      url: `/api/auth/github/callback?code=temporary-code&state=${state}`,
      headers: { cookie: oauthCookie },
    });
    expect(callback.statusCode).toBe(302);
    expect(callback.headers.location).toBe(auth.frontendUrl);
    expect(upsertGitHubUser).toHaveBeenCalledWith("12345", "Artem");
    const setCookies = callback.headers["set-cookie"] as string[];
    const sessionCookie = setCookies.find((cookie) => cookie.startsWith("cooksi_session="))?.split(";")[0];
    expect(sessionCookie).toBeDefined();

    const current = await app.inject({ url: "/api/auth/me", headers: { cookie: sessionCookie } });
    expect(current.json()).toEqual(user);

    const forged = await app.inject({ url: "/api/auth/me", headers: { cookie: `${sessionCookie}tampered` } });
    expect(forged.statusCode).toBe(401);

    const logout = await app.inject({ method: "POST", url: "/api/auth/logout", headers: { cookie: sessionCookie } });
    expect(logout.statusCode).toBe(204);
    expect(logout.headers["set-cookie"]).toContain("Max-Age=0");
  });
});
