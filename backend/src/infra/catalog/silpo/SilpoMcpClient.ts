// SilpoMcpClient — calls tools of the official Silpo MCP (streamable HTTP) with the user's bearer token.
// Only the read tools listed in READ_TOOLS can be called: cart writes stay Post-MVP (Safe-Write rule).
// Transport and HTTP failures are mapped to the catalog errors the HTTP layer already understands.

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport, StreamableHTTPError } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { AuthExpiredError, RateLimitedError, UpstreamTimeoutError } from "../errors.js";

export const READ_TOOLS = [
  "silpo_list_branches",
  "silpo_find_products_batch",
  "silpo_get_product_details",
  "silpo_get_similar_products",
  "silpo_get_replacements",
  "silpo_get_time_slots",
] as const;
export type SilpoReadTool = (typeof READ_TOOLS)[number];

/** The seam the adapter depends on; tests replace it with recorded fixtures. */
export interface SilpoToolCaller {
  call(tool: SilpoReadTool, args: Record<string, unknown>): Promise<unknown>;
}

export class SilpoToolError extends Error {
  constructor(readonly tool: string, message: string) {
    super(`${tool}: ${message}`);
    this.name = "SilpoToolError";
  }
}

export const DEFAULT_SILPO_MCP_URL = "https://mcp.silpo.ua/mcp";
const TIMEOUT_MS = 15_000;

/** Maps SDK / HTTP errors to catalog errors; anything unknown becomes "provider unavailable". */
export function mapTransportError(error: unknown): Error {
  if (error instanceof AuthExpiredError || error instanceof RateLimitedError || error instanceof UpstreamTimeoutError) return error;
  if (error instanceof UnauthorizedError) return new AuthExpiredError();
  if (error instanceof StreamableHTTPError) {
    if (error.code === 401 || error.code === 403) return new AuthExpiredError();
    if (error.code === 429) return new RateLimitedError(60_000);
    return new UpstreamTimeoutError();
  }
  if (error instanceof SilpoToolError) return error;
  return new UpstreamTimeoutError();
}

/** Extracts the JSON payload of a tool result (first text content), failing on isError results. */
export function readToolResult(tool: string, result: unknown): unknown {
  const value = result as { isError?: boolean; content?: Array<{ type?: string; text?: string }>; structuredContent?: unknown };
  if (value.structuredContent !== undefined && !value.isError) return value.structuredContent;
  const text = value.content?.find((item) => item.type === "text")?.text;
  if (value.isError) throw new SilpoToolError(tool, text?.slice(0, 200) ?? "tool error");
  if (!text) throw new SilpoToolError(tool, "empty tool result");
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new SilpoToolError(tool, "tool result is not JSON");
  }
}

/** One MCP session per adapter instance (i.e. per user request), connected lazily. */
export class SilpoMcpClient implements SilpoToolCaller {
  private client: Promise<Client> | null = null;

  constructor(
    private readonly accessToken: string,
    private readonly url: string = DEFAULT_SILPO_MCP_URL,
  ) {}

  async call(tool: SilpoReadTool, args: Record<string, unknown>): Promise<unknown> {
    if (!READ_TOOLS.includes(tool)) throw new SilpoToolError(tool, "tool is not allowed");
    try {
      const client = await this.connect();
      const result = await client.callTool({ name: tool, arguments: args }, undefined, { timeout: TIMEOUT_MS });
      return readToolResult(tool, result);
    } catch (error) {
      if (!(error instanceof SilpoToolError)) this.client = null;
      throw mapTransportError(error);
    }
  }

  async close(): Promise<void> {
    const pending = this.client;
    this.client = null;
    if (pending) await (await pending.catch(() => null))?.close().catch(() => undefined);
  }

  private connect(): Promise<Client> {
    if (!this.client) {
      const transport = new StreamableHTTPClientTransport(new URL(this.url), {
        requestInit: { headers: { Authorization: `Bearer ${this.accessToken}` } },
      });
      const client = new Client({ name: "cooksi-backend", version: "0.1.0" });
      this.client = client.connect(transport, { timeout: TIMEOUT_MS }).then(() => client);
      this.client.catch(() => {
        this.client = null;
      });
    }
    return this.client;
  }
}
