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
  /** Releases the MCP session (and its open stream with the bearer token), if the caller holds one. */
  close?(): Promise<void>;
}

export class SilpoToolError extends Error {
  constructor(readonly tool: string, message: string) {
    super(`${tool}: ${message}`);
    this.name = "SilpoToolError";
  }
}

export const DEFAULT_SILPO_MCP_URL = "https://mcp.silpo.ua/mcp";
const TIMEOUT_MS = 15_000;
/**
 * A session idle this long is closed. Callers get a fresh client per request and do not dispose it, so
 * without this every request would leave an MCP session and its SSE stream (with the user's token) open.
 */
const IDLE_CLOSE_MS = 5_000;

/** How long closing waits for the server to acknowledge the session DELETE before dropping the stream anyway. */
const TERMINATE_TIMEOUT_MS = 2_000;

/** The part of the SDK Client the adapter uses; tests replace the connection with a fake. */
export type SilpoMcpSession = Pick<Client, "callTool" | "close">;
type SessionFactory = (url: string, accessToken: string) => Promise<SilpoMcpSession>;

async function connectSession(url: string, accessToken: string): Promise<SilpoMcpSession> {
  const transport = new StreamableHTTPClientTransport(new URL(url), {
    requestInit: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
  const client = new Client({ name: "cooksi-backend", version: "0.1.0" });
  try {
    await client.connect(transport, { timeout: TIMEOUT_MS });
  } catch (error) {
    await client.close().catch(() => undefined);
    throw error;
  }
  return {
    callTool: client.callTool.bind(client),
    // Client.close() only drops the local stream; the DELETE ends the server-side session too.
    close: () => closeSession(() => transport.terminateSession(), () => client.close()),
  };
}

/**
 * Best-effort release: asks the server to end the session (DELETE with Mcp-Session-Id; 405 and errors are
 * ignored), waiting at most TERMINATE_TIMEOUT_MS, then closes the local transport, which also aborts a
 * DELETE that is still pending.
 */
export async function closeSession(
  terminate: () => Promise<void>,
  closeLocal: () => Promise<void>,
  terminateTimeoutMs: number = TERMINATE_TIMEOUT_MS,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, terminateTimeoutMs);
    timer.unref?.();
  });
  try {
    await Promise.race([terminate().catch(() => undefined), deadline]);
  } finally {
    clearTimeout(timer);
    await closeLocal().catch(() => undefined);
  }
}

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

interface SessionEntry {
  session: Promise<SilpoMcpSession>;
  inFlight: number;
  /** No longer handed to new calls; closed as soon as its own in-flight calls finish. */
  detached: boolean;
  closing: Promise<void> | null;
}

function closeEntry(entry: SessionEntry): Promise<void> {
  entry.closing ??= entry.session.then(
    (session) => session.close().catch(() => undefined),
    () => undefined,
  );
  return entry.closing;
}

/** One MCP session per adapter instance (i.e. per user request), connected lazily and closed when idle. */
export class SilpoMcpClient implements SilpoToolCaller {
  private current: SessionEntry | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly accessToken: string,
    private readonly url: string = DEFAULT_SILPO_MCP_URL,
    private readonly options: { idleCloseMs?: number; connect?: SessionFactory } = {},
  ) {}

  async call(tool: SilpoReadTool, args: Record<string, unknown>): Promise<unknown> {
    if (!READ_TOOLS.includes(tool)) throw new SilpoToolError(tool, "tool is not allowed");
    this.cancelIdleClose();
    const entry = this.acquire();
    entry.inFlight += 1;
    try {
      const client = await entry.session;
      const result = await client.callTool({ name: tool, arguments: args }, undefined, { timeout: TIMEOUT_MS });
      return readToolResult(tool, result);
    } catch (error) {
      // A broken session gets no new calls; it is closed (not just forgotten) once its parallel calls finish,
      // so one failure does not abort the other lookups still running on it.
      if (!(error instanceof SilpoToolError)) this.detach(entry);
      throw mapTransportError(error);
    } finally {
      entry.inFlight -= 1;
      if (entry.inFlight === 0) {
        if (entry.detached) void closeEntry(entry);
        else if (this.current === entry) this.scheduleIdleClose();
      }
    }
  }

  /** Releases the session now, including calls still running on it. */
  async close(): Promise<void> {
    this.cancelIdleClose();
    const entry = this.current;
    if (!entry) return;
    this.detach(entry);
    await closeEntry(entry);
  }

  private acquire(): SessionEntry {
    if (!this.current) {
      const session = (this.options.connect ?? connectSession)(this.url, this.accessToken);
      session.catch(() => undefined); // awaited by the call that created it; this only avoids an unhandled rejection
      this.current = { session, inFlight: 0, detached: false, closing: null };
    }
    return this.current;
  }

  private detach(entry: SessionEntry): void {
    entry.detached = true;
    if (this.current === entry) this.current = null;
  }

  private scheduleIdleClose(): void {
    this.cancelIdleClose();
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      if (this.current?.inFlight === 0) void this.close();
    }, this.options.idleCloseMs ?? IDLE_CLOSE_MS);
    this.idleTimer.unref?.();
  }

  private cancelIdleClose(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }
}
