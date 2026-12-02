// /api/silpo/* — linking a user's Silpo account (ADR-0009): status, connect (OAuth 2.1 + PKCE S256),
// callback and disconnect. Tokens never reach the browser: the frontend only learns "connected or not".

import { randomBytes, timingSafeEqual } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { cookieHeader, createSilpoOAuthState, readSilpoOAuthState, SILPO_OAUTH_COOKIE } from "../../infra/auth/session.js";
import type { SilpoConnectionService } from "../../infra/silpo/SilpoConnectionService.js";

export interface SilpoRouteOptions {
  /** null when Silpo linking is not configured (CATALOG_PROVIDER is not "silpo" or env vars are missing) */
  silpo: Pick<SilpoConnectionService, "status" | "startConnect" | "completeConnect" | "disconnect"> | null;
  resolveUserId: (request: FastifyRequest) => Promise<string | null>;
  sessionSecret: string | null;
  frontendUrl: string | null;
}

const CallbackQuerySchema = z.object({
  code: z.string().min(1).max(2048).optional(),
  state: z.string().min(1).max(256).optional(),
  error: z.string().max(256).optional(),
});

const COOKIE_PATH = "/api/silpo";

function fail(reply: FastifyReply, status: number, code: string, message: string) {
  return reply.code(status).send({ error: { code, message } });
}

/** Settings page URL; tolerates a frontend URL with or without a trailing slash. */
function settingsUrl(frontendUrl: string | null, result: "connected" | "error"): string {
  const path = `settings?silpo=${result}`;
  if (!frontendUrl) return `/${path}`;
  try {
    return new URL(path, frontendUrl.endsWith("/") ? frontendUrl : `${frontendUrl}/`).toString();
  } catch {
    return `/${path}`; // an invalid base (demo mode reads APP_FRONTEND_URL unvalidated) must not break the redirect
  }
}

const sameText = (left: string, right: string) => {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
};

export async function silpoRoutes(app: FastifyInstance, options: SilpoRouteOptions): Promise<void> {
  app.setErrorHandler((error, request, reply) => {
    const status = typeof error.statusCode === "number" ? error.statusCode : 500;
    if (status >= 400 && status < 500) return fail(reply, 400, "VALIDATION_FAILED", "Invalid request");
    request.log.error({ err: { name: error.name } }, "silpo request failed");
    return fail(reply, 500, "INTERNAL_ERROR", "Unexpected server error");
  });

  app.get("/api/silpo/connection", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return fail(reply, 401, "AUTH_EXPIRED", "Sign in required");
    if (!options.silpo) return reply.send({ configured: false, connected: false, expiresAt: null });
    return reply.send(await options.silpo.status(userId));
  });

  app.post("/api/silpo/connect", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return fail(reply, 401, "AUTH_EXPIRED", "Sign in required");
    if (!options.silpo || !options.sessionSecret) return fail(reply, 503, "PROVIDER_UNAVAILABLE", "Silpo linking is not configured");

    const state = randomBytes(24).toString("base64url");
    try {
      const { url, codeVerifier } = await options.silpo.startConnect(state);
      reply.header("set-cookie", cookieHeader(SILPO_OAUTH_COOKIE, createSilpoOAuthState(userId, state, codeVerifier, options.sessionSecret), 600, COOKIE_PATH));
      return reply.send({ authorizeUrl: url });
    } catch (error) {
      request.log.warn({ err: { name: (error as Error).name } }, "silpo authorization discovery failed");
      return fail(reply, 424, "PROVIDER_UNAVAILABLE", "Silpo authorization is unavailable");
    }
  });

  app.get("/api/silpo/callback", { logLevel: "silent" }, async (request, reply) => {
    const target = (result: "connected" | "error") => settingsUrl(options.frontendUrl, result);
    const clear = cookieHeader(SILPO_OAUTH_COOKIE, "", 0, COOKIE_PATH);
    reply.header("set-cookie", clear);
    if (!options.silpo || !options.sessionSecret) return reply.redirect(target("error"));

    const query = CallbackQuerySchema.safeParse(request.query);
    const saved = readSilpoOAuthState(request, options.sessionSecret);
    const userId = await options.resolveUserId(request);
    const valid =
      query.success &&
      !query.data.error &&
      query.data.code &&
      query.data.state &&
      saved &&
      userId &&
      saved.userId === userId &&
      sameText(saved.state, query.data.state);
    if (!valid || !query.success || !query.data.code || !saved || !userId) return reply.redirect(target("error"));

    try {
      await options.silpo.completeConnect(userId, query.data.code, saved.verifier);
      return reply.redirect(target("connected"));
    } catch (error) {
      request.log.warn({ err: { name: (error as Error).name } }, "silpo token exchange failed");
      return reply.redirect(target("error"));
    }
  });

  app.delete("/api/silpo/connection", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return fail(reply, 401, "AUTH_EXPIRED", "Sign in required");
    if (options.silpo) await options.silpo.disconnect(userId);
    return reply.code(204).send();
  });
}
