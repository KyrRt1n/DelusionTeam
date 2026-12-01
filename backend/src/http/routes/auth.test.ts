import Fastify, { type FastifyRequest } from "fastify";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { OAuthUserStore } from "../../infra/db/PrismaOAuthUserStore.js";
import { createSession, SESSION_COOKIE } from "../../infra/auth/session.js";
import { authRoutes, resolveExistingUserId, type AuthOptions } from "./auth.js";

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

  it("does not treat a signed cookie of a deleted user as a session", async () => {
    // Only the cookie header is read; the cast avoids building a full Fastify request.
    const request = { headers: { cookie: `${SESSION_COOKIE}=${createSession(user.id, auth.sessionSecret)}` } } as unknown as FastifyRequest;
    expect(await resolveExistingUserId(request, auth)).toBe(user.id);
    findById.mockResolvedValueOnce(null);
    expect(await resolveExistingUserId(request, auth)).toBeNull();
    expect(await resolveExistingUserId(request, null)).toBeNull();
  });

  it("keeps sessions for two GitHub users separate", async () => {
    const first = { id: "3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d", displayName: "Artem" };
    const second = { id: "4a3b2c1d-0e9f-4b8a-9d7e-6f5a4b3c2d1e", displayName: "Misha" };
    const identities = [
      { id: "12345", displayName: first.displayName },
      { id: "67890", displayName: second.displayName },
    ];
    const multiUserAuth: AuthOptions = {
      ...auth,
      client: { getIdentity: vi.fn().mockResolvedValueOnce(identities[0]).mockResolvedValueOnce(identities[1]) },
      users: {
        upsertGitHubUser: vi.fn(async (githubId) => (githubId === "12345" ? first : second)),
        findById: vi.fn(async (id) => [first, second].find((account) => account.id === id) ?? null),
      },
    };
    const multiUserApp = Fastify();
    multiUserApp.register(authRoutes, { auth: multiUserAuth });

    try {
      const sessionCookies: string[] = [];
      for (const identity of identities) {
        const start = await multiUserApp.inject("/api/auth/github");
        const state = new URL(start.headers.location as string).searchParams.get("state");
        const oauthCookie = (start.headers["set-cookie"] as string).split(";")[0];
        const callback = await multiUserApp.inject({
          url: `/api/auth/github/callback?code=temporary-code&state=${state}`,
          headers: { cookie: oauthCookie },
        });
        expect(callback.statusCode).toBe(302);
        const cookies = callback.headers["set-cookie"] as string[];
        const sessionCookie = cookies.find((cookie) => cookie.startsWith("cooksi_session="))?.split(";")[0];
        expect(sessionCookie).toBeDefined();
        sessionCookies.push(sessionCookie as string);
        expect(multiUserAuth.users.upsertGitHubUser).toHaveBeenCalledWith(identity.id, identity.displayName);
      }

      const firstCurrent = await multiUserApp.inject({ url: "/api/auth/me", headers: { cookie: sessionCookies[0] } });
      const secondCurrent = await multiUserApp.inject({ url: "/api/auth/me", headers: { cookie: sessionCookies[1] } });
      expect(firstCurrent.json()).toEqual(first);
      expect(secondCurrent.json()).toEqual(second);
    } finally {
      await multiUserApp.close();
    }
  });
});

describe("demo sign-in", () => {
  const demoUser = { id: "00000000-0000-4000-8000-00000000d001", displayName: "Демо-студент" };
  const build = (overrides: Partial<AuthOptions>, found: typeof demoUser | null = demoUser) => {
    const demoApp = Fastify();
    const lookup = vi.fn().mockResolvedValue(found);
    demoApp.register(authRoutes, { auth: { ...auth, users: { upsertGitHubUser, findById: lookup }, ...overrides } });
    return { demoApp, lookup };
  };

  it("reports which sign-in methods are available", async () => {
    const { demoApp } = build({ githubEnabled: false, demoLogin: true });
    expect((await demoApp.inject("/api/auth/options")).json()).toEqual({ github: false, demo: true });
    expect((await app.inject("/api/auth/options")).json()).toEqual({ github: true, demo: false });
    const none = Fastify();
    none.register(authRoutes, { auth: null });
    expect((await none.inject("/api/auth/options")).json()).toEqual({ github: false, demo: false });
    await Promise.all([demoApp.close(), none.close()]);
  });

  it("signs in a seeded demo account and keeps GitHub closed when it is not configured", async () => {
    const { demoApp, lookup } = build({ githubEnabled: false, demoLogin: true });
    const login = await demoApp.inject({ method: "POST", url: "/api/auth/demo", payload: { account: "student" } });
    expect(login.statusCode).toBe(200);
    expect(login.json()).toEqual(demoUser);
    expect(lookup).toHaveBeenCalledWith(demoUser.id);
    const cookie = String(login.headers["set-cookie"]);
    expect(cookie).toContain(`${SESSION_COOKIE}=`);
    const me = await demoApp.inject({ url: "/api/auth/me", headers: { cookie: cookie.split(";")[0]! } });
    expect(me.statusCode).toBe(200);
    expect((await demoApp.inject("/api/auth/github")).statusCode).toBe(503);
    await demoApp.close();
  });

  it("is off unless enabled, rejects unknown accounts and explains a missing seed", async () => {
    expect((await app.inject({ method: "POST", url: "/api/auth/demo", payload: { account: "student" } })).statusCode).toBe(503);
    const { demoApp } = build({ demoLogin: true });
    expect((await demoApp.inject({ method: "POST", url: "/api/auth/demo", payload: { account: "admin" } })).statusCode).toBe(400);
    await demoApp.close();
    const { demoApp: unseeded } = build({ demoLogin: true }, null);
    const missing = await unseeded.inject({ method: "POST", url: "/api/auth/demo", payload: { account: "athlete" } });
    expect(missing.statusCode).toBe(503);
    expect(missing.json().error.message).toContain("db:seed");
    await unseeded.close();
  });
});
