// SilpoOAuthClient — OAuth 2.1 + PKCE S256 against the Silpo authorization server (ADR-0009).
// Endpoints are discovered from the MCP server's protected-resource metadata; the client_id is
// registered once per environment (DCR) and comes from SILPO_OAUTH_CLIENT_ID.

import {
  discoverOAuthServerInfo,
  exchangeAuthorization,
  refreshAuthorization,
  startAuthorization,
} from "@modelcontextprotocol/sdk/client/auth.js";
import { z } from "zod";
import { UpstreamTimeoutError } from "../catalog/errors.js";

export interface SilpoTokens {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date;
}

export interface SilpoOAuth {
  authorizationUrl(state: string): Promise<{ url: string; codeVerifier: string }>;
  exchange(code: string, codeVerifier: string): Promise<SilpoTokens>;
  refresh(refreshToken: string): Promise<SilpoTokens>;
  revoke(token: string): Promise<void>;
}

/** Used when the provider does not say how long a token lives. */
const DEFAULT_TOKEN_TTL_S = 3600;
/** Discovery and token calls sit on the plan/branches request path, so a stalled provider must not hang it. */
const DEFAULT_TIMEOUT_MS = 10_000;

type ServerInfo = Awaited<ReturnType<typeof discoverOAuthServerInfo>>;

/** The deadline signal rejects fetch and, after headers arrived, reading the body with one of these names. */
function isTimeout(error: unknown): boolean {
  const name = typeof error === "object" && error !== null && "name" in error ? error.name : undefined;
  return name === "TimeoutError" || name === "AbortError";
}

/** Maps a timeout anywhere in a provider call (request or a stalled body) to UpstreamTimeoutError. */
async function mapTimeout<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (isTimeout(error)) throw new UpstreamTimeoutError();
    throw error;
  }
}

export class SilpoOAuthClient implements SilpoOAuth {
  private info: Promise<ServerInfo> | null = null;

  constructor(
    private readonly options: { mcpUrl: string; clientId: string; redirectUri: string; timeoutMs?: number },
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * fetch with a deadline. A timeout becomes UpstreamTimeoutError ("provider unavailable"); other failures
   * (e.g. a network TypeError) are rethrown as is. The deadline also covers reading the body, which the
   * public methods map through mapTimeout.
   */
  private readonly fetchFn = async (url: string | URL, init?: RequestInit): Promise<Response> => {
    const timeout = AbortSignal.timeout(this.options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    try {
      return await fetch(url, { ...init, signal });
    } catch (error) {
      if (timeout.aborted) throw new UpstreamTimeoutError();
      throw error;
    }
  };

  async authorizationUrl(state: string): Promise<{ url: string; codeVerifier: string }> {
    const info = await this.discover();
    const { authorizationUrl, codeVerifier } = await startAuthorization(info.authorizationServerUrl, {
      ...(info.authorizationServerMetadata ? { metadata: info.authorizationServerMetadata } : {}),
      clientInformation: { client_id: this.options.clientId },
      redirectUrl: this.options.redirectUri,
      state,
      resource: this.resource(info),
    });
    return { url: authorizationUrl.toString(), codeVerifier };
  }

  async exchange(code: string, codeVerifier: string): Promise<SilpoTokens> {
    const info = await this.discover();
    const tokens = await mapTimeout(() => exchangeAuthorization(info.authorizationServerUrl, {
      ...(info.authorizationServerMetadata ? { metadata: info.authorizationServerMetadata } : {}),
      clientInformation: { client_id: this.options.clientId },
      authorizationCode: code,
      codeVerifier,
      redirectUri: this.options.redirectUri,
      resource: this.resource(info),
      fetchFn: this.fetchFn,
    }));
    return this.toTokens(tokens);
  }

  async refresh(refreshToken: string): Promise<SilpoTokens> {
    const info = await this.discover();
    const tokens = await mapTimeout(() => refreshAuthorization(info.authorizationServerUrl, {
      ...(info.authorizationServerMetadata ? { metadata: info.authorizationServerMetadata } : {}),
      clientInformation: { client_id: this.options.clientId },
      refreshToken,
      resource: this.resource(info),
      fetchFn: this.fetchFn,
    }));
    return this.toTokens(tokens, refreshToken);
  }

  /** Best effort (RFC 7009): a provider without a revocation endpoint simply forgets the token on expiry. */
  async revoke(token: string): Promise<void> {
    const info = await this.discover();
    // Not part of every metadata variant the SDK models, so it is read and validated explicitly.
    const endpoint = z.string().url().safeParse((info.authorizationServerMetadata as { revocation_endpoint?: unknown } | undefined)?.revocation_endpoint);
    if (!endpoint.success) return;
    await this.fetchFn(endpoint.data, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token, client_id: this.options.clientId }),
    });
  }

  private discover(): Promise<ServerInfo> {
    if (!this.info) {
      this.info = mapTimeout(() => discoverOAuthServerInfo(this.options.mcpUrl, { fetchFn: this.fetchFn }));
      this.info.catch(() => {
        this.info = null;
      });
    }
    return this.info;
  }

  private resource(info: ServerInfo): URL {
    return new URL(info.resourceMetadata?.resource ?? this.options.mcpUrl);
  }

  private toTokens(tokens: { access_token: string; refresh_token?: string | undefined; expires_in?: number | undefined }, previousRefresh: string | null = null): SilpoTokens {
    const ttl = typeof tokens.expires_in === "number" && tokens.expires_in > 0 ? tokens.expires_in : DEFAULT_TOKEN_TTL_S;
    return {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token ?? previousRefresh,
      expiresAt: new Date(this.now().getTime() + ttl * 1000),
    };
  }
}
