import { createHash, randomBytes } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { GitHubOAuthClient } from "../../infra/auth/GitHubOAuthClient.js";
import {
  OAUTH_COOKIE,
  SESSION_COOKIE,
  cookieHeader,
  createOAuthState,
  createSession,
  readOAuthState,
  readSession,
} from "../../infra/auth/session.js";
import { DEMO_ACCOUNT_KEYS, DEMO_ACCOUNTS } from "../../infra/auth/demoAccounts.js";
import type { OAuthUserStore } from "../../infra/db/PrismaOAuthUserStore.js";

const CallbackQuerySchema = z.object({ code: z.string().min(1), state: z.string().min(1) });
const DemoLoginBodySchema = z.object({ account: z.enum(DEMO_ACCOUNT_KEYS) }).strict();
const SESSION_MAX_AGE = 7 * 24 * 60 * 60;

export interface AuthOptions {
  client: Pick<GitHubOAuthClient, "getIdentity">;
  users: OAuthUserStore;
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
  frontendUrl: string;
  sessionSecret: string;
  /** false when only demo sign-in is configured (no GitHub OAuth App); default true */
  githubEnabled?: boolean;
  /** local demo accounts may sign in (DEMO_LOGIN=true outside production); default false */
  demoLogin?: boolean;
}

const githubReady = (auth: AuthOptions | null): auth is AuthOptions => auth !== null && auth.githubEnabled !== false;
const notConfigured = { error: { code: "PROVIDER_UNAVAILABLE", message: "Sign-in is not configured" } };

export function resolveSessionUserId(request: FastifyRequest, options: AuthOptions | null): string | null {
  return options ? readSession(request, options.sessionSecret) : null;
}

/** Like resolveSessionUserId, but a signed cookie of a deleted account is not a session (same rule as /api/auth/me). */
export async function resolveExistingUserId(request: FastifyRequest, options: AuthOptions | null): Promise<string | null> {
  const userId = resolveSessionUserId(request, options);
  if (!userId || !options) return null;
  return (await options.users.findById(userId)) ? userId : null;
}

export async function authRoutes(app: FastifyInstance, options: { auth: AuthOptions | null }): Promise<void> {
  // Which sign-in methods the UI may offer.
  app.get("/api/auth/options", async (_request, reply) =>
    reply.send({ github: githubReady(options.auth), demo: options.auth?.demoLogin === true }));

  // Local demo accounts from `npm run db:seed`; off unless DEMO_LOGIN=true outside production.
  app.post("/api/auth/demo", async (request, reply) => {
    const auth = options.auth;
    if (!auth?.demoLogin) return reply.code(503).send({ error: { code: "PROVIDER_UNAVAILABLE", message: "Demo sign-in is not enabled" } });
    const body = DemoLoginBodySchema.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ error: { code: "VALIDATION_FAILED", message: "Unknown demo account" } });
    const user = await auth.users.findById(DEMO_ACCOUNTS[body.data.account].id);
    if (!user) {
      return reply.code(503).send({ error: { code: "PROVIDER_UNAVAILABLE", message: "Demo accounts are missing: run npm run db:seed" } });
    }
    reply.header("Set-Cookie", cookieHeader(SESSION_COOKIE, createSession(user.id, auth.sessionSecret), SESSION_MAX_AGE));
    return reply.send(user);
  });

  app.get("/api/auth/github", async (_request, reply) => {
    const auth = options.auth;
    if (!githubReady(auth)) return reply.code(503).send(notConfigured);

    const state = randomBytes(24).toString("base64url");
    const verifier = randomBytes(32).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", auth.clientId);
    url.searchParams.set("redirect_uri", auth.callbackUrl);
    url.searchParams.set("state", state);
    url.searchParams.set("code_challenge", challenge);
    url.searchParams.set("code_challenge_method", "S256");

    reply.header("Set-Cookie", cookieHeader(OAUTH_COOKIE, createOAuthState(state, verifier, auth.sessionSecret), 600, "/api/auth/github"));
    return reply.redirect(url.toString());
  });

  // The callback URL contains a short-lived OAuth code and must not appear in request logs.
  app.get("/api/auth/github/callback", { logLevel: "silent" }, async (request, reply) => {
    const auth = options.auth;
    if (!githubReady(auth)) return reply.code(503).send(notConfigured);
    const query = CallbackQuerySchema.safeParse(request.query);
    const saved = readOAuthState(request, auth.sessionSecret);
    if (!query.success || !saved || query.data.state !== saved.state) {
      return reply.code(400).send({ error: { code: "VALIDATION_FAILED", message: "Invalid sign-in callback" } });
    }

    reply.header("Set-Cookie", cookieHeader(OAUTH_COOKIE, "", 0, "/api/auth/github"));
    try {
      const identity = await auth.client.getIdentity(query.data.code, saved.verifier, auth.clientId, auth.clientSecret, auth.callbackUrl);
      const user = await auth.users.upsertGitHubUser(identity.id, identity.displayName);
      reply.header("Set-Cookie", [
        cookieHeader(OAUTH_COOKIE, "", 0, "/api/auth/github"),
        cookieHeader(SESSION_COOKIE, createSession(user.id, auth.sessionSecret), SESSION_MAX_AGE),
      ]);
      return reply.redirect(auth.frontendUrl);
    } catch {
      return reply.code(502).send({ error: { code: "PROVIDER_UNAVAILABLE", message: "Sign-in failed" } });
    }
  });

  app.get("/api/auth/me", async (request, reply) => {
    const userId = resolveSessionUserId(request, options.auth);
    if (!userId || !options.auth) return reply.code(401).send({ error: { code: "AUTH_EXPIRED", message: "Sign in required" } });
    const user = await options.auth.users.findById(userId);
    if (!user) return reply.code(401).send({ error: { code: "AUTH_EXPIRED", message: "Sign in required" } });
    return reply.send(user);
  });

  app.post("/api/auth/logout", async (_request, reply) => {
    reply.header("Set-Cookie", cookieHeader(SESSION_COOKIE, "", 0));
    return reply.code(204).send();
  });
}
