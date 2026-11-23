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

type ServerInfo = Awaited<ReturnType<typeof discoverOAuthServerInfo>>;

export class SilpoOAuthClient implements SilpoOAuth {
  private info: Promise<ServerInfo> | null = null;

  constructor(
    private readonly options: { mcpUrl: string; clientId: string; redirectUri: string },
    private readonly now: () => Date = () => new Date(),
  ) {}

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
    const tokens = await exchangeAuthorization(info.authorizationServerUrl, {
      ...(info.authorizationServerMetadata ? { metadata: info.authorizationServerMetadata } : {}),
      clientInformation: { client_id: this.options.clientId },
      authorizationCode: code,
      codeVerifier,
      redirectUri: this.options.redirectUri,
      resource: this.resource(info),
    });
    return this.toTokens(tokens);
  }

  async refresh(refreshToken: string): Promise<SilpoTokens> {
    const info = await this.discover();
    const tokens = await refreshAuthorization(info.authorizationServerUrl, {
      ...(info.authorizationServerMetadata ? { metadata: info.authorizationServerMetadata } : {}),
      clientInformation: { client_id: this.options.clientId },
      refreshToken,
      resource: this.resource(info),
    });
    return this.toTokens(tokens, refreshToken);
  }

  /** Best effort (RFC 7009): a provider without a revocation endpoint simply forgets the token on expiry. */
  async revoke(token: string): Promise<void> {
    const info = await this.discover();
    // Not part of every metadata variant the SDK models, so it is read and validated explicitly.
    const endpoint = z.string().url().safeParse((info.authorizationServerMetadata as { revocation_endpoint?: unknown } | undefined)?.revocation_endpoint);
    if (!endpoint.success) return;
    await fetch(endpoint.data, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token, client_id: this.options.clientId }),
      signal: AbortSignal.timeout(5000),
    });
  }

  private discover(): Promise<ServerInfo> {
    if (!this.info) {
      this.info = discoverOAuthServerInfo(this.options.mcpUrl);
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
