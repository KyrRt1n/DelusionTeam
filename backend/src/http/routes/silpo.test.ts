import Fastify from "fastify";
import { describe, expect, it, vi } from "vitest";
import { createSession, readSession, SILPO_OAUTH_COOKIE } from "../../infra/auth/session.js";
import { silpoRoutes, type SilpoRouteOptions } from "./silpo.js";

const user = "3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d";
const other = "d9f91a8c-cc3d-47c0-9c0b-5a0b335cf90f";
const secret = "test-secret-with-at-least-thirty-two-characters";
const session = (userId: string) => `cooksi_session=${createSession(userId, secret)}`;

function service() {
  return {
    status: vi.fn(async () => ({ configured: true, connected: false, expiresAt: null })),
    startConnect: vi.fn(async (state: string) => ({ url: `https://auth.silpo.example/authorize?state=${state}`, codeVerifier: "v".repeat(43) })),
    completeConnect: vi.fn(async () => undefined),
    disconnect: vi.fn(async () => undefined),
  };
}

function build(silpo: SilpoRouteOptions["silpo"], frontendUrl: string | null = "http://localhost:5173/") {
  const app = Fastify({ logger: false });
  app.register(silpoRoutes, {
    silpo,
    resolveUserId: async (request) => readSession(request, secret),
    sessionSecret: secret,
    frontendUrl,
  });
  return app;
}

/** Runs POST /connect and returns the state and the cookie the browser would send back. */
async function connect(app: ReturnType<typeof build>, userId = user) {
  const response = await app.inject({ method: "POST", url: "/api/silpo/connect", headers: { cookie: session(userId) } });
  const url = new URL(response.json().authorizeUrl as string);
  const setCookie = String(response.headers["set-cookie"]);
  const oauthCookie = setCookie.split(";")[0] ?? "";
  return { response, state: url.searchParams.get("state") ?? "", oauthCookie, setCookie };
}

describe("Silpo account linking routes (ADR-0009)", () => {
  it("requires a session everywhere except the provider callback", async () => {
    const app = build(service());
    for (const [method, url] of [["GET", "/api/silpo/connection"], ["POST", "/api/silpo/connect"], ["DELETE", "/api/silpo/connection"]] as const) {
      const response = await app.inject({ method, url });
      expect(response.statusCode).toBe(401);
      expect(response.json().error.code).toBe("AUTH_EXPIRED");
    }
    await app.close();
  });

  it("reports 'not configured' instead of failing when linking is off", async () => {
    const app = build(null);
    const status = await app.inject({ method: "GET", url: "/api/silpo/connection", headers: { cookie: session(user) } });
    expect(status.json()).toEqual({ configured: false, connected: false, expiresAt: null });
    const start = await app.inject({ method: "POST", url: "/api/silpo/connect", headers: { cookie: session(user) } });
    expect(start.statusCode).toBe(503);
    expect(start.json().error.code).toBe("PROVIDER_UNAVAILABLE");
    await app.close();
  });

  it("starts PKCE with a random state in a short-lived HttpOnly cookie scoped to /api/silpo", async () => {
    const app = build(service());
    const first = await connect(app);
    const second = await connect(app);
    expect(first.response.statusCode).toBe(200);
    expect(first.state.length).toBeGreaterThanOrEqual(32);
    expect(first.state).not.toBe(second.state);
    expect(first.setCookie).toContain(`${SILPO_OAUTH_COOKIE}=`);
    expect(first.setCookie).toContain("HttpOnly");
    expect(first.setCookie).toContain("Path=/api/silpo");
    expect(first.setCookie).toContain("Max-Age=600");
    // the verifier is sealed in the cookie, never shown to the page
    expect(first.response.body).not.toContain("v".repeat(43));
    await app.close();
  });

  it("completes the link for the same user and redirects to the settings page", async () => {
    const silpo = service();
    const app = build(silpo);
    const { state, oauthCookie } = await connect(app);
    const callback = await app.inject({
      method: "GET",
      url: `/api/silpo/callback?code=abc&state=${state}`,
      headers: { cookie: `${session(user)}; ${oauthCookie}` },
    });
    expect(callback.statusCode).toBe(302);
    expect(callback.headers.location).toBe("http://localhost:5173/settings?silpo=connected");
    expect(silpo.completeConnect).toHaveBeenCalledWith(user, "abc", "v".repeat(43));
    expect(String(callback.headers["set-cookie"])).toContain("Max-Age=0");
    await app.close();
  });

  it("builds a valid settings URL when the frontend URL has no trailing slash", async () => {
    const silpo = service();
    const app = build(silpo, "http://localhost:5173");
    const { state, oauthCookie } = await connect(app);
    const ok = await app.inject({ method: "GET", url: `/api/silpo/callback?code=abc&state=${state}`, headers: { cookie: `${session(user)}; ${oauthCookie}` } });
    expect(ok.headers.location).toBe("http://localhost:5173/settings?silpo=connected");
    const bad = await app.inject({ method: "GET", url: "/api/silpo/callback?code=abc&state=wrong" });
    expect(bad.headers.location).toBe("http://localhost:5173/settings?silpo=error");
    await app.close();
  });

  it("falls back to a relative settings path when no frontend URL is configured", async () => {
    const app = build(null, null);
    const response = await app.inject({ method: "GET", url: "/api/silpo/callback?code=abc&state=x" });
    expect(response.headers.location).toBe("/settings?silpo=error");
    await app.close();
  });

  it("rejects a wrong state, a missing cookie, another signed-in user and a provider error", async () => {
    const silpo = service();
    const app = build(silpo);
    const { state, oauthCookie } = await connect(app);
    const cases = [
      { url: `/api/silpo/callback?code=abc&state=wrong`, cookie: `${session(user)}; ${oauthCookie}` },
      { url: `/api/silpo/callback?code=abc&state=${state}`, cookie: session(user) },
      { url: `/api/silpo/callback?code=abc&state=${state}`, cookie: `${session(other)}; ${oauthCookie}` },
      { url: `/api/silpo/callback?error=access_denied&state=${state}`, cookie: `${session(user)}; ${oauthCookie}` },
    ];
    for (const item of cases) {
      const response = await app.inject({ method: "GET", url: item.url, headers: { cookie: item.cookie } });
      expect(response.headers.location).toBe("http://localhost:5173/settings?silpo=error");
    }
    expect(silpo.completeConnect).not.toHaveBeenCalled();
    await app.close();
  });

  it("redirects with an error when the token exchange fails, without leaking details", async () => {
    const silpo = { ...service(), completeConnect: vi.fn(async () => Promise.reject(new Error("token endpoint said: secret"))) };
    const app = build(silpo);
    const { state, oauthCookie } = await connect(app);
    const response = await app.inject({ method: "GET", url: `/api/silpo/callback?code=abc&state=${state}`, headers: { cookie: `${session(user)}; ${oauthCookie}` } });
    expect(response.headers.location).toBe("http://localhost:5173/settings?silpo=error");
    expect(response.body).not.toContain("secret");
    await app.close();
  });

  it("answers 424 when the authorization server cannot be discovered", async () => {
    const app = build({ ...service(), startConnect: vi.fn(async () => Promise.reject(new Error("dns"))) });
    const response = await app.inject({ method: "POST", url: "/api/silpo/connect", headers: { cookie: session(user) } });
    expect(response.statusCode).toBe(424);
    await app.close();
  });

  it("disconnects with 204", async () => {
    const silpo = service();
    const app = build(silpo);
    const response = await app.inject({ method: "DELETE", url: "/api/silpo/connection", headers: { cookie: session(user) } });
    expect(response.statusCode).toBe(204);
    expect(silpo.disconnect).toHaveBeenCalledWith(user);
    await app.close();
  });
});
