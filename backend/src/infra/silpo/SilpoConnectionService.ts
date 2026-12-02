// SilpoConnectionService — a user's linked Silpo account (ADR-0009): connect, status, disconnect and a
// per-user Silpo catalog. Tokens live only here and in the encrypted SilpoConnection row; they are never
// logged or sent to the frontend. An expired token is refreshed once; if that fails the link is removed
// and the user plans with the mock catalog (demo data) until they connect again.

import { InvalidGrantError, InvalidTokenError } from "@modelcontextprotocol/sdk/server/auth/errors.js";
import type { StoreCatalogPort } from "../../domain/ports/StoreCatalogPort.js";
import type { SilpoCatalogFactory } from "../catalog/CatalogResolver.js";
import { AuthExpiredError, UpstreamTimeoutError } from "../catalog/errors.js";
import { SilpoMcpAdapter } from "../catalog/SilpoMcpAdapter.js";
import { SilpoMcpClient, type SilpoReadTool, type SilpoToolCaller } from "../catalog/silpo/SilpoMcpClient.js";
import type { SilpoConnectionStore } from "../db/PrismaSilpoConnectionStore.js";
import type { SilpoOAuth, SilpoTokens } from "./SilpoOAuthClient.js";
import { decryptToken, encryptToken, TokenDecryptError } from "./tokenCrypto.js";

export interface SilpoConnectionStatus {
  configured: boolean;
  connected: boolean;
  expiresAt: string | null;
}

/** Refresh a little before the provider's expiry so a request never starts with a dying token. */
const EXPIRY_MARGIN_MS = 60_000;

export class SilpoConnectionService implements SilpoCatalogFactory {
  private readonly refreshing = new Map<string, Promise<string | null>>();

  constructor(
    private readonly store: SilpoConnectionStore,
    private readonly oauth: SilpoOAuth,
    private readonly key: Buffer,
    private readonly callerFor: (accessToken: string) => SilpoToolCaller = (token) => new SilpoMcpClient(token),
    private readonly now: () => Date = () => new Date(),
  ) {}

  async status(userId: string): Promise<SilpoConnectionStatus> {
    const row = await this.store.find(userId);
    return { configured: true, connected: row !== null, expiresAt: row ? row.expiresAt.toISOString() : null };
  }

  startConnect(state: string): Promise<{ url: string; codeVerifier: string }> {
    return this.oauth.authorizationUrl(state);
  }

  async completeConnect(userId: string, code: string, codeVerifier: string): Promise<void> {
    await this.save(userId, await this.oauth.exchange(code, codeVerifier));
  }

  async disconnect(userId: string): Promise<void> {
    const row = await this.store.find(userId);
    if (!row) return;
    await this.store.delete(userId);
    try {
      await this.oauth.revoke(decryptToken(row.refreshTokenEnc ?? row.accessTokenEnc, this.key));
    } catch {
      // The link is already gone locally; revocation is best effort.
    }
  }

  /** A Silpo catalog bound to the user's account, or null when the user has no usable link. */
  async forUser(userId: string): Promise<StoreCatalogPort | null> {
    const token = await this.validAccessToken(userId);
    if (!token) return null;
    return new SilpoMcpAdapter(new RefreshingCaller(token, this.callerFor, (rejected) => this.refreshAfterRejection(userId, rejected)));
  }

  private async validAccessToken(userId: string): Promise<string | null> {
    const row = await this.store.find(userId);
    if (!row) return null;
    if (row.expiresAt.getTime() - EXPIRY_MARGIN_MS > this.now().getTime()) {
      try {
        return decryptToken(row.accessTokenEnc, this.key);
      } catch {
        await this.store.deleteIfUnchanged(userId, row.accessTokenEnc);
        return null;
      }
    }
    return this.refresh(userId, row.accessTokenEnc);
  }

  /** Called once when Silpo rejects a token that looked valid (401 invalid_token). */
  private async refreshAfterRejection(userId: string, rejectedAccessToken: string): Promise<string | null> {
    const row = await this.store.find(userId);
    if (!row) return null;
    // Another request may already have replaced the rejected token.
    try {
      if (decryptToken(row.accessTokenEnc, this.key) !== rejectedAccessToken) return decryptToken(row.accessTokenEnc, this.key);
    } catch {
      // fall through to refresh, which forgets an undecryptable row
    }
    return this.refresh(userId, row.accessTokenEnc);
  }

  /**
   * One refresh per user at a time: concurrent requests wait for the same result instead of racing with
   * the same (rotating) refresh token. The row is removed only when the provider rejects the refresh
   * token itself (invalid_grant / invalid_token) and only if nobody stored newer tokens meanwhile.
   */
  private refresh(userId: string, staleAccessEnc: string): Promise<string | null> {
    const running = this.refreshing.get(userId);
    if (running) return running;
    const task = (async (): Promise<string | null> => {
      const row = await this.store.find(userId);
      if (!row) return null;
      if (row.accessTokenEnc !== staleAccessEnc && row.expiresAt.getTime() - EXPIRY_MARGIN_MS > this.now().getTime()) {
        return decryptToken(row.accessTokenEnc, this.key);
      }
      let refreshToken: string;
      try {
        if (!row.refreshTokenEnc) throw new TokenDecryptError();
        refreshToken = decryptToken(row.refreshTokenEnc, this.key);
      } catch {
        await this.store.deleteIfUnchanged(userId, row.accessTokenEnc);
        return null;
      }
      try {
        const tokens = await this.oauth.refresh(refreshToken);
        await this.save(userId, tokens);
        return tokens.accessToken;
      } catch (error) {
        if (error instanceof InvalidGrantError || error instanceof InvalidTokenError) {
          await this.store.deleteIfUnchanged(userId, row.accessTokenEnc);
          return null;
        }
        // Outages (5xx, temporarily_unavailable, network) keep the link: the provider is just unavailable.
        throw new UpstreamTimeoutError();
      }
    })();
    this.refreshing.set(userId, task);
    void task.finally(() => this.refreshing.delete(userId)).catch(() => undefined);
    return task;
  }

  private save(userId: string, tokens: SilpoTokens): Promise<void> {
    return this.store.upsert({
      userId,
      accessTokenEnc: encryptToken(tokens.accessToken, this.key),
      refreshTokenEnc: tokens.refreshToken ? encryptToken(tokens.refreshToken, this.key) : null,
      expiresAt: tokens.expiresAt,
    });
  }
}

/** Retries a call exactly once with a refreshed token after an AuthExpiredError. */
export class RefreshingCaller implements SilpoToolCaller {
  private caller: SilpoToolCaller;
  private refreshed = false;

  constructor(
    token: string,
    private readonly callerFor: (accessToken: string) => SilpoToolCaller,
    private readonly refreshToken: (rejectedAccessToken: string) => Promise<string | null>,
  ) {
    this.token = token;
    this.caller = callerFor(token);
  }

  private token: string;

  async call(tool: SilpoReadTool, args: Record<string, unknown>): Promise<unknown> {
    try {
      return await this.caller.call(tool, args);
    } catch (error) {
      if (!(error instanceof AuthExpiredError) || this.refreshed) throw error;
      this.refreshed = true;
      const token = await this.refreshToken(this.token);
      if (!token) throw error;
      this.token = token;
      const rejected = this.caller;
      this.caller = this.callerFor(token);
      // The rejected session is useless now; close it instead of leaving its stream open.
      await rejected.close?.().catch(() => undefined);
      return this.caller.call(tool, args);
    }
  }

  async close(): Promise<void> {
    await this.caller.close?.();
  }
}
