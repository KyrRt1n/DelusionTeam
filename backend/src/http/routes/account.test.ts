import Fastify from "fastify";
import { afterAll, describe, expect, it, vi } from "vitest";
import { AVATAR_IDS, type AvatarId } from "../../domain/profile/avatar.js";
import { createSession, SESSION_COOKIE } from "../../infra/auth/session.js";
import { accountRoutes } from "./account.js";
import { authRoutes, resolveSessionUserId, type AuthOptions } from "./auth.js";

const first = { id: "11111111-1111-4111-8111-111111111111", displayName: "First", avatarId: "egg" as AvatarId };
const second = { id: "22222222-2222-4222-8222-222222222222", displayName: "Second", avatarId: "pear" as AvatarId };
const accounts = new Map([[first.id, first], [second.id, second]]);
const setAvatar = vi.fn(async (id: string, avatarId: AvatarId) => {
  const account = accounts.get(id);
  if (!account) return false;
  account.avatarId = avatarId;
  return true;
});
const auth: AuthOptions = {
  client: { getIdentity: vi.fn() },
  users: { upsertGitHubUser: vi.fn(), findById: async (id) => accounts.get(id) ?? null },
  clientId: "test", clientSecret: "test", callbackUrl: "http://localhost/callback",
  frontendUrl: "http://localhost/", sessionSecret: "avatar-test-session-secret-at-least-32-chars",
};
const app = Fastify();
void app.register(authRoutes, { auth });
void app.register(accountRoutes, { users: { setAvatar }, resolveUserId: async (request) => resolveSessionUserId(request, auth) });
const cookie = (id: string) => `${SESSION_COOKIE}=${createSession(id, auth.sessionSecret)}`;
  const put = (id: string, payload: Record<string, unknown>) => app.inject({ method: "PUT", url: "/api/account/avatar", headers: { cookie: cookie(id) }, payload });
afterAll(async () => app.close());

describe("account avatar route", () => {
  it("rejects anonymous and forged sessions before writing", async () => {
    const before = setAvatar.mock.calls.length;
    const anonymous = await app.inject({ method: "PUT", url: "/api/account/avatar", payload: { avatarId: "lemon" } });
    const forged = await app.inject({ method: "PUT", url: "/api/account/avatar", headers: { cookie: `${cookie(first.id)}tampered` }, payload: { avatarId: "lemon" } });
    expect(anonymous.statusCode).toBe(401);
    expect(forged.statusCode).toBe(401);
    expect(setAvatar.mock.calls).toHaveLength(before);
  });

  it.each([{ avatarId: "unsupported" }, { avatarId: null }, {}, { avatarId: "toast", userId: second.id }])("rejects invalid or owner-spoofing bodies %j", async (payload) => {
    const before = setAvatar.mock.calls.length;
    expect((await put(first.id, payload)).statusCode).toBe(400);
    expect(setAvatar.mock.calls).toHaveLength(before);
  });

  it.each(AVATAR_IDS)("accepts the collection avatar %s", async (avatarId) => {
    const response = await put(first.id, { avatarId });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ avatarId });
  });

  it("persists independent choices for two signed sessions and supports identical repeats", async () => {
    await put(first.id, { avatarId: "mushroom" });
    await put(second.id, { avatarId: "lemon" });
    expect((await put(first.id, { avatarId: "mushroom" })).statusCode).toBe(200);
    const currentFirst = await app.inject({ url: "/api/auth/me", headers: { cookie: cookie(first.id) } });
    const currentSecond = await app.inject({ url: "/api/auth/me", headers: { cookie: cookie(second.id) } });
    expect(currentFirst.json()).toEqual({ ...first, avatarId: "mushroom" });
    expect(currentSecond.json()).toEqual({ ...second, avatarId: "lemon" });
  });

  it("rejects a valid session for an account that no longer exists", async () => {
    expect((await put("33333333-3333-4333-8333-333333333333", { avatarId: "toast" })).statusCode).toBe(401);
  });
});
