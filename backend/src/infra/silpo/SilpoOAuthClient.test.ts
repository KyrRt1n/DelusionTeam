import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { UpstreamTimeoutError } from "../catalog/errors.js";
import { SilpoOAuthClient } from "./SilpoOAuthClient.js";

let server: Server | null = null;

type TokenBehaviour = "stall" | "stall-body";

/**
 * An authorization server whose discovery answers normally and whose token endpoint stalls, either before
 * sending headers or after headers with the body never finished. Counts token requests so a test can show
 * the timeout hit the token call, not discovery.
 */
async function providerWithStalledToken(behaviour: TokenBehaviour): Promise<{ mcpUrl: string; tokenRequests: () => number }> {
  let tokenRequests = 0;
  server = createServer((request, response) => {
    const origin = `http://${request.headers.host ?? ""}`;
    if (request.url === "/.well-known/oauth-authorization-server") {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({
        issuer: origin,
        authorization_endpoint: `${origin}/authorize`,
        token_endpoint: `${origin}/token`,
        response_types_supported: ["code"],
        code_challenge_methods_supported: ["S256"],
      }));
      return;
    }
    if (request.url === "/token") {
      tokenRequests += 1;
      if (behaviour === "stall-body") {
        response.writeHead(200, { "content-type": "application/json" });
        response.write('{"access_token":');
      }
      return;
    }
    // No protected-resource metadata: the SDK falls back to the MCP origin as the authorization server.
    response.writeHead(404);
    response.end();
  });
  await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { mcpUrl: `http://127.0.0.1:${port}/mcp`, tokenRequests: () => tokenRequests };
}

const client = (mcpUrl: string) => new SilpoOAuthClient({ mcpUrl, clientId: "client", redirectUri: "http://localhost/cb", timeoutMs: 300 });

afterEach(async () => {
  server?.closeAllConnections();
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  server = null;
});

describe("SilpoOAuthClient timeouts", () => {
  it("fails a refresh with UpstreamTimeoutError when the token endpoint stalls after discovery", async () => {
    const provider = await providerWithStalledToken("stall");
    const started = Date.now();
    await expect(client(provider.mcpUrl).refresh("rt")).rejects.toBeInstanceOf(UpstreamTimeoutError);
    expect(provider.tokenRequests()).toBe(1);
    expect(Date.now() - started).toBeLessThan(4000);
  }, 5000);

  it("fails a code exchange with UpstreamTimeoutError when the token endpoint stalls after discovery", async () => {
    const provider = await providerWithStalledToken("stall");
    await expect(client(provider.mcpUrl).exchange("code", "verifier")).rejects.toBeInstanceOf(UpstreamTimeoutError);
    expect(provider.tokenRequests()).toBe(1);
  }, 5000);

  it("maps a token response whose body stalls after headers to UpstreamTimeoutError", async () => {
    const provider = await providerWithStalledToken("stall-body");
    const oauth = client(provider.mcpUrl);
    await expect(oauth.exchange("code", "verifier")).rejects.toBeInstanceOf(UpstreamTimeoutError);
    await expect(oauth.refresh("rt")).rejects.toBeInstanceOf(UpstreamTimeoutError);
    expect(provider.tokenRequests()).toBe(2);
  }, 5000);
});
