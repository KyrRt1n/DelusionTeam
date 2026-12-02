import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UpstreamTimeoutError } from "../errors.js";
import { closeSession, SilpoMcpClient, type SilpoMcpSession } from "./SilpoMcpClient.js";

const okResult = { content: [{ type: "text" as const, text: "{\"ok\":true}" }] };

function fakeSessions(callTool: () => Promise<unknown> = async () => okResult) {
  const sessions: Array<{ closed: boolean }> = [];
  const connect = vi.fn(async (): Promise<SilpoMcpSession> => {
    const state = { closed: false };
    sessions.push(state);
    const session = {
      callTool: vi.fn(callTool),
      close: vi.fn(async () => {
        state.closed = true;
      }),
    };
    return session as unknown as SilpoMcpSession;
  });
  return { sessions, connect };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("SilpoMcpClient session lifecycle", () => {
  it("reuses one session for back-to-back calls and closes it once idle", async () => {
    vi.useFakeTimers();
    const { sessions, connect } = fakeSessions();
    const client = new SilpoMcpClient("token", "http://mcp.test/mcp", { idleCloseMs: 1000, connect });
    await client.call("silpo_list_branches", {});
    await client.call("silpo_list_branches", {});
    expect(connect).toHaveBeenCalledTimes(1);
    expect(sessions[0]?.closed).toBe(false);

    await vi.advanceTimersByTimeAsync(1000);
    expect(sessions[0]?.closed).toBe(true);
  });

  it("opens a new session for a call after the idle close", async () => {
    vi.useFakeTimers();
    const { sessions, connect } = fakeSessions();
    const client = new SilpoMcpClient("token", "http://mcp.test/mcp", { idleCloseMs: 1000, connect });
    await client.call("silpo_list_branches", {});
    await vi.advanceTimersByTimeAsync(1000);
    expect(await client.call("silpo_list_branches", {})).toEqual({ ok: true });
    expect(sessions.map((session) => session.closed)).toEqual([true, false]);
  });

  it("closes a session that failed with a transport error instead of only forgetting it", async () => {
    const { sessions, connect } = fakeSessions(async () => Promise.reject(new Error("socket hang up")));
    const client = new SilpoMcpClient("token", "http://mcp.test/mcp", { connect });
    await expect(client.call("silpo_list_branches", {})).rejects.toBeInstanceOf(UpstreamTimeoutError);
    await vi.waitFor(() => expect(sessions[0]?.closed).toBe(true));
    await client.close();
  });

  it("close() releases the open session", async () => {
    const { sessions, connect } = fakeSessions();
    const client = new SilpoMcpClient("token", "http://mcp.test/mcp", { connect });
    await client.call("silpo_list_branches", {});
    await client.close();
    expect(sessions[0]?.closed).toBe(true);
  });

  it("a transport error on one call does not abort parallel calls on the same session", async () => {
    let releaseSlow: () => void = () => undefined;
    let calls = 0;
    const { sessions, connect } = fakeSessions(async () => {
      calls += 1;
      if (calls === 1) return Promise.reject(new Error("socket hang up"));
      await new Promise<void>((resolve) => {
        releaseSlow = resolve;
      });
      return okResult;
    });
    const client = new SilpoMcpClient("token", "http://mcp.test/mcp", { connect });
    const failing = client.call("silpo_list_branches", {});
    const slow = client.call("silpo_find_products_batch", {});
    await expect(failing).rejects.toBeInstanceOf(UpstreamTimeoutError);
    await vi.waitFor(() => expect(calls).toBe(2));
    expect(sessions[0]?.closed).toBe(false);

    releaseSlow();
    expect(await slow).toEqual({ ok: true });
    await vi.waitFor(() => expect(sessions[0]?.closed).toBe(true));
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("gives a call after a transport error a fresh session", async () => {
    let calls = 0;
    const { sessions, connect } = fakeSessions(async () => {
      calls += 1;
      if (calls === 1) throw new Error("socket hang up");
      return okResult;
    });
    const client = new SilpoMcpClient("token", "http://mcp.test/mcp", { connect });
    await expect(client.call("silpo_list_branches", {})).rejects.toBeInstanceOf(UpstreamTimeoutError);
    expect(await client.call("silpo_list_branches", {})).toEqual({ ok: true });
    expect(connect).toHaveBeenCalledTimes(2);
    await client.close();
    expect(sessions.map((session) => session.closed)).toEqual([true, true]);
  });
});

describe("Silpo MCP session release", () => {
  it("ends the server-side session (DELETE) before dropping the local stream on idle close", async () => {
    vi.useFakeTimers();
    const order: string[] = [];
    vi.spyOn(Client.prototype, "connect").mockResolvedValue(undefined);
    vi.spyOn(Client.prototype, "callTool").mockResolvedValue(okResult);
    const terminate = vi.spyOn(StreamableHTTPClientTransport.prototype, "terminateSession").mockImplementation(async () => {
      order.push("terminate");
    });
    vi.spyOn(Client.prototype, "close").mockImplementation(async () => {
      order.push("close");
    });
    const client = new SilpoMcpClient("token", "http://mcp.test/mcp", { idleCloseMs: 1000 });
    await client.call("silpo_list_branches", {});
    expect(terminate).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);
    expect(order).toEqual(["terminate", "close"]);
  });

  it("still closes locally when the DELETE fails or hangs", async () => {
    const closeLocal = vi.fn(async () => undefined);
    await closeSession(async () => Promise.reject(new Error("405")), closeLocal);
    expect(closeLocal).toHaveBeenCalledTimes(1);

    vi.useFakeTimers();
    const hanging = closeSession(() => new Promise<void>(() => undefined), closeLocal, 500);
    await vi.advanceTimersByTimeAsync(500);
    await hanging;
    expect(closeLocal).toHaveBeenCalledTimes(2);
  });
});
