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
import type { OAuthUserStore } from "../../infra/db/PrismaOAuthUserStore.js";

const CallbackQuerySchema = z.object({ code: z.string().min(1), state: z.string().min(1) });

export interface AuthOptions {
  client: Pick<GitHubOAuthClient, "getIdentity">;
  users: OAuthUserStore;
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
  frontendUrl: string;
  sessionSecret: string;
}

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
  app.get("/api/auth/github", async (_request, reply) => {
    const auth = options.auth;
    if (!auth) return reply.code(503).send({ error: { code: "PROVIDER_UNAVAILABLE", message: "Sign-in is not configured" } });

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
    if (!auth) return reply.code(503).send({ error: { code: "PROVIDER_UNAVAILABLE", message: "Sign-in is not configured" } });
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
        cookieHeader(SESSION_COOKIE, createSession(user.id, auth.sessionSecret), 7 * 24 * 60 * 60),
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
