import { InvalidGrantError, ServerError } from "@modelcontextprotocol/sdk/server/auth/errors.js";
import { describe, expect, it, vi } from "vitest";
import { AuthExpiredError, UpstreamTimeoutError } from "../catalog/errors.js";
import type { SilpoToolCaller } from "../catalog/silpo/SilpoMcpClient.js";
import type { SilpoConnectionStore, StoredSilpoConnection } from "../db/PrismaSilpoConnectionStore.js";
import { RefreshingCaller, SilpoConnectionService } from "./SilpoConnectionService.js";
import type { SilpoOAuth } from "./SilpoOAuthClient.js";
import { decryptToken, encryptToken, parseTokenKey, TokenDecryptError, TokenKeyError } from "./tokenCrypto.js";

const key = parseTokenKey("a".repeat(64));
const user = "3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d";
const now = new Date("2026-11-23T12:00:00.000Z");

class MemoryStore implements SilpoConnectionStore {
  rows = new Map<string, StoredSilpoConnection>();
  async find(userId: string) {
    return this.rows.get(userId) ?? null;
  }
  async upsert(connection: StoredSilpoConnection) {
    this.rows.set(connection.userId, connection);
  }
  async delete(userId: string) {
    this.rows.delete(userId);
  }
  async deleteIfUnchanged(userId: string, accessTokenEnc: string) {
    if (this.rows.get(userId)?.accessTokenEnc === accessTokenEnc) this.rows.delete(userId);
  }
}

const oauth = (overrides: Partial<SilpoOAuth> = {}): SilpoOAuth => ({
  authorizationUrl: vi.fn(async (state: string) => ({ url: `https://auth.example/authorize?state=${state}`, codeVerifier: "v".repeat(43) })),
  exchange: vi.fn(async () => ({ accessToken: "access-1", refreshToken: "refresh-1", expiresAt: new Date(now.getTime() + 3600_000) })),
  refresh: vi.fn(async () => ({ accessToken: "access-2", refreshToken: "refresh-2", expiresAt: new Date(now.getTime() + 3600_000) })),
  revoke: vi.fn(async () => undefined),
  ...overrides,
});

const store = (expiresInMs: number, refresh: string | null = "refresh-1") => {
  const memory = new MemoryStore();
  memory.rows.set(user, {
    userId: user,
    accessTokenEnc: encryptToken("access-1", key),
    refreshTokenEnc: refresh ? encryptToken(refresh, key) : null,
    expiresAt: new Date(now.getTime() + expiresInMs),
  });
  return memory;
};

describe("token encryption (ADR-0009)", () => {
  it("round-trips and never stores the plain token", () => {
    const sealed = encryptToken("secret-token", key);
    expect(sealed.startsWith("v1:")).toBe(true);
    expect(sealed).not.toContain("secret-token");
    expect(decryptToken(sealed, key)).toBe("secret-token");
    expect(encryptToken("secret-token", key)).not.toBe(sealed); // random IV
  });

  it("detects tampering and a wrong key", () => {
    const sealed = encryptToken("secret-token", key);
    const parts = sealed.split(":");
    const tampered = [parts[0], parts[1], parts[2], Buffer.from("other").toString("base64url")].join(":");
    expect(() => decryptToken(tampered, key)).toThrow(TokenDecryptError);
    expect(() => decryptToken(sealed, parseTokenKey("b".repeat(64)))).toThrow(TokenDecryptError);
    expect(() => decryptToken("v2:a:b:c", key)).toThrow(TokenDecryptError);
  });

  it("accepts only 32-byte keys", () => {
    expect(parseTokenKey(Buffer.alloc(32, 1).toString("base64")).length).toBe(32);
    expect(() => parseTokenKey("short")).toThrow(TokenKeyError);
  });
});

describe("SilpoConnectionService", () => {
  it("stores tokens encrypted after the code exchange and reports the status", async () => {
    const memory = new MemoryStore();
    const service = new SilpoConnectionService(memory, oauth(), key, undefined, () => now);
    expect(await service.status(user)).toEqual({ configured: true, connected: false, expiresAt: null });
    await service.completeConnect(user, "code", "v".repeat(43));
    const row = memory.rows.get(user);
    expect(row?.accessTokenEnc).not.toContain("access-1");
    expect(decryptToken(row?.accessTokenEnc ?? "", key)).toBe("access-1");
    expect((await service.status(user)).connected).toBe(true);
  });

  it("returns no Silpo catalog for a user without a link (the resolver then uses demo data)", async () => {
    const service = new SilpoConnectionService(new MemoryStore(), oauth(), key, undefined, () => now);
    expect(await service.forUser(user)).toBeNull();
  });

  it("uses a valid token without refreshing", async () => {
    const auth = oauth();
    const seen: string[] = [];
    const service = new SilpoConnectionService(store(600_000), auth, key, (token) => ({ call: async () => seen.push(token) }), () => now);
    const catalog = await service.forUser(user);
    expect(catalog).not.toBeNull();
    expect(auth.refresh).not.toHaveBeenCalled();
  });

  it("refreshes an expired token once and stores the new pair", async () => {
    const memory = store(-1000);
    const auth = oauth();
    const service = new SilpoConnectionService(memory, auth, key, undefined, () => now);
    expect(await service.forUser(user)).not.toBeNull();
    expect(auth.refresh).toHaveBeenCalledWith("refresh-1");
    expect(decryptToken(memory.rows.get(user)?.accessTokenEnc ?? "", key)).toBe("access-2");
  });

  it("forgets the link when the provider rejects the refresh token", async () => {
    const memory = store(-1000);
    const service = new SilpoConnectionService(memory, oauth({ refresh: vi.fn(async () => Promise.reject(new InvalidGrantError("expired"))) }), key, undefined, () => now);
    expect(await service.forUser(user)).toBeNull();
    expect(memory.rows.has(user)).toBe(false);
  });

  it("keeps the link but reports the provider unavailable on a network failure during refresh", async () => {
    const memory = store(-1000);
    const service = new SilpoConnectionService(memory, oauth({ refresh: vi.fn(async () => Promise.reject(new TypeError("fetch failed"))) }), key, undefined, () => now);
    await expect(service.forUser(user)).rejects.toBeInstanceOf(UpstreamTimeoutError);
    expect(memory.rows.has(user)).toBe(true);
  });

  it("forgets an expired link without a refresh token", async () => {
    const memory = store(-1000, null);
    const service = new SilpoConnectionService(memory, oauth(), key, undefined, () => now);
    expect(await service.forUser(user)).toBeNull();
    expect(memory.rows.has(user)).toBe(false);
  });

  it("disconnect deletes the row and revokes best-effort even if revocation fails", async () => {
    const memory = store(600_000);
    const service = new SilpoConnectionService(memory, oauth({ revoke: vi.fn(async () => Promise.reject(new Error("down"))) }), key, undefined, () => now);
    await service.disconnect(user);
    expect(memory.rows.has(user)).toBe(false);
    await expect(service.disconnect(user)).resolves.toBeUndefined();
  });
});

describe("SilpoConnectionService review regressions", () => {
  it("keeps the link when the token endpoint answers 5xx (ServerError is an OAuthError too)", async () => {
    const memory = store(-1000);
    const service = new SilpoConnectionService(memory, oauth({ refresh: vi.fn(async () => Promise.reject(new ServerError("bad gateway"))) }), key, undefined, () => now);
    await expect(service.forUser(user)).rejects.toBeInstanceOf(UpstreamTimeoutError);
    expect(memory.rows.has(user)).toBe(true);
  });

  it("refreshes once for concurrent requests, so a rotating refresh token never unlinks the account", async () => {
    const memory = store(-1000);
    let calls = 0;
    const refresh = vi.fn(async (token: string) => {
      calls += 1;
      if (token !== "refresh-1" || calls > 1) throw new InvalidGrantError("already used");
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { accessToken: "access-2", refreshToken: "refresh-2", expiresAt: new Date(now.getTime() + 3600_000) };
    });
    const service = new SilpoConnectionService(memory, oauth({ refresh }), key, undefined, () => now);
    const [first, second] = await Promise.all([service.forUser(user), service.forUser(user)]);
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(memory.rows.has(user)).toBe(true);
  });
});

describe("RefreshingCaller", () => {
  it("retries exactly once with a refreshed token after 401", async () => {
    const tokens: string[] = [];
    const callerFor = (token: string): SilpoToolCaller => ({
      call: async () => {
        tokens.push(token);
        if (token === "old") throw new AuthExpiredError();
        return { ok: true };
      },
    });
    const refresh = vi.fn(async () => "new");
    const caller = new RefreshingCaller("old", callerFor, refresh);
    expect(await caller.call("silpo_list_branches", {})).toEqual({ ok: true });
    expect(tokens).toEqual(["old", "new"]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("does not loop when the refreshed token is rejected too", async () => {
    const refresh = vi.fn(async () => "new");
    const caller = new RefreshingCaller("old", () => ({ call: async () => Promise.reject(new AuthExpiredError()) }), refresh);
    await expect(caller.call("silpo_list_branches", {})).rejects.toBeInstanceOf(AuthExpiredError);
    await expect(caller.call("silpo_list_branches", {})).rejects.toBeInstanceOf(AuthExpiredError);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("closes the rejected session when it switches to the refreshed token", async () => {
    const closed: string[] = [];
    const callerFor = (token: string): SilpoToolCaller => ({
      call: async () => {
        if (token === "old") throw new AuthExpiredError();
        return { ok: true };
      },
      close: async () => {
        closed.push(token);
      },
    });
    const caller = new RefreshingCaller("old", callerFor, async () => "new");
    await caller.call("silpo_list_branches", {});
    expect(closed).toEqual(["old"]);
    await caller.close();
    expect(closed).toEqual(["old", "new"]);
  });
});
