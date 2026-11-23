// Silpo account linking: GET/DELETE /api/silpo/connection and POST /api/silpo/connect.
// The frontend never sees Silpo tokens: it only reads the connection status and follows the authorize URL.

export type SilpoConnection = { configured: boolean; connected: boolean; expiresAt: string | null };

type Request = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export class SilpoHttpError extends Error {
  constructor(readonly status: number, readonly code: string | null, operation: "status" | "connect" | "disconnect") {
    super(`Silpo ${operation} failed (${status}${code ? ` ${code}` : ""})`);
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function isSilpoConnection(value: unknown): value is SilpoConnection {
  return isRecord(value) && typeof value["configured"] === "boolean" && typeof value["connected"] === "boolean"
    && (value["expiresAt"] === null || (typeof value["expiresAt"] === "string" && !Number.isNaN(Date.parse(value["expiresAt"]))));
}

/** Only an absolute http(s) URL is followed; anything else is treated as a broken response. */
export function isSafeAuthorizeUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

async function errorCode(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    return isRecord(body) && isRecord(body["error"]) && typeof body["error"]["code"] === "string" ? body["error"]["code"] : null;
  } catch {
    return null;
  }
}

export async function getSilpoConnection(request: Request = fetch): Promise<SilpoConnection> {
  const response = await request("/api/silpo/connection", { credentials: "include" });
  if (!response.ok) throw new SilpoHttpError(response.status, await errorCode(response), "status");
  const body: unknown = await response.json();
  if (!isSilpoConnection(body)) throw new Error("Invalid Silpo connection response");
  return body;
}

export async function startSilpoConnect(request: Request = fetch): Promise<string> {
  const response = await request("/api/silpo/connect", { method: "POST", credentials: "include" });
  if (!response.ok) throw new SilpoHttpError(response.status, await errorCode(response), "connect");
  const body: unknown = await response.json();
  if (!isRecord(body) || !isSafeAuthorizeUrl(body["authorizeUrl"])) throw new Error("Invalid Silpo connect response");
  return body["authorizeUrl"];
}

export async function disconnectSilpo(request: Request = fetch): Promise<void> {
  const response = await request("/api/silpo/connection", { method: "DELETE", credentials: "include" });
  if (!response.ok) throw new SilpoHttpError(response.status, await errorCode(response), "disconnect");
}

/** Outcome of the OAuth round-trip from `?silpo=connected|error`; anything else is ignored. */
export function silpoReturnNotice(search: string): "connected" | "error" | null {
  const value = new URLSearchParams(search).get("silpo");
  return value === "connected" || value === "error" ? value : null;
}
