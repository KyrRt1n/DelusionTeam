import { createHmac, timingSafeEqual } from "node:crypto";
import type { FastifyRequest } from "fastify";
import { z } from "zod";

const SessionSchema = z.object({ userId: z.string().uuid(), expiresAt: z.number() });
const OAuthStateSchema = z.object({ state: z.string(), verifier: z.string(), expiresAt: z.number() });
export const SESSION_COOKIE = "cooksi_session";
export const OAUTH_COOKIE = "cooksi_oauth";

function signature(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

function seal(value: object, secret: string): string {
  const data = Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${data}.${signature(data, secret)}`;
}

function unseal(value: string | undefined, secret: string): unknown {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expected = Buffer.from(signature(parts[0], secret));
  const actual = Buffer.from(parts[1]);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    return JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as unknown;
  } catch {
    return null;
  }
}

export function readCookie(request: FastifyRequest, name: string): string | undefined {
  const item = request.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return item?.slice(name.length + 1);
}

export function cookieHeader(name: string, value: string, maxAgeSeconds: number, path = "/"): string {
  const secure = process.env["NODE_ENV"] === "production" ? "; Secure" : "";
  return `${name}=${value}; HttpOnly; SameSite=Lax; Path=${path}; Max-Age=${maxAgeSeconds}${secure}`;
}

export function createSession(userId: string, secret: string): string {
  return seal({ userId, expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 }, secret);
}

export function readSession(request: FastifyRequest, secret: string): string | null {
  const parsed = SessionSchema.safeParse(unseal(readCookie(request, SESSION_COOKIE), secret));
  return parsed.success && parsed.data.expiresAt > Date.now() ? parsed.data.userId : null;
}

export function createOAuthState(state: string, verifier: string, secret: string): string {
  return seal({ state, verifier, expiresAt: Date.now() + 10 * 60 * 1000 }, secret);
}

export function readOAuthState(request: FastifyRequest, secret: string): { state: string; verifier: string } | null {
  const parsed = OAuthStateSchema.safeParse(unseal(readCookie(request, OAUTH_COOKIE), secret));
  return parsed.success && parsed.data.expiresAt > Date.now()
    ? { state: parsed.data.state, verifier: parsed.data.verifier }
    : null;
}

// Silpo account linking (ADR-0009): PKCE verifier and state live in a short-lived signed cookie that is
// also bound to the Cooksi user who started the flow, so a callback can never link another account.
export const SILPO_OAUTH_COOKIE = "cooksi_silpo_oauth";
const SilpoOAuthStateSchema = z.object({ userId: z.string().uuid(), state: z.string().min(16), verifier: z.string().min(43), expiresAt: z.number() });

export function createSilpoOAuthState(userId: string, state: string, verifier: string, secret: string): string {
  return seal({ userId, state, verifier, expiresAt: Date.now() + 10 * 60 * 1000 }, secret);
}

export function readSilpoOAuthState(request: FastifyRequest, secret: string): { userId: string; state: string; verifier: string } | null {
  const parsed = SilpoOAuthStateSchema.safeParse(unseal(readCookie(request, SILPO_OAUTH_COOKIE), secret));
  return parsed.success && parsed.data.expiresAt > Date.now()
    ? { userId: parsed.data.userId, state: parsed.data.state, verifier: parsed.data.verifier }
    : null;
}
