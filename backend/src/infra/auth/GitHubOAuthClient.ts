import { z } from "zod";

const TokenSchema = z.object({ access_token: z.string().min(1) });
const GitHubUserSchema = z.object({
  id: z.number().int().positive(),
  login: z.string().min(1),
  name: z.string().nullable(),
});

export interface GitHubIdentity {
  id: string;
  displayName: string;
}

export class GitHubOAuthClient {
  constructor(private readonly request: typeof fetch = fetch) {}

  async getIdentity(code: string, verifier: string, clientId: string, clientSecret: string, callbackUrl: string): Promise<GitHubIdentity> {
    const tokenResponse = await this.request("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, code, code_verifier: verifier, redirect_uri: callbackUrl }),
      signal: AbortSignal.timeout(10000),
    });
    if (!tokenResponse.ok) throw new Error("GitHub token exchange failed");
    const token = TokenSchema.parse(await tokenResponse.json());

    const userResponse = await this.request("https://api.github.com/user", {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token.access_token}`,
        "User-Agent": "Cooksi",
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!userResponse.ok) throw new Error("GitHub identity lookup failed");
    const user = GitHubUserSchema.parse(await userResponse.json());
    return { id: String(user.id), displayName: user.name || user.login };
  }
}
