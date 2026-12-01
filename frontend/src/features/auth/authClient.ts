import { isAvatarId, type AvatarId } from "../avatar/avatars.js";

export const currentUserKey = ["current-user"] as const;

export interface AuthUser {
  id: string;
  displayName: string;
  avatarId?: AvatarId;
}

type Request = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function isAuthUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate["id"] === "string" && typeof candidate["displayName"] === "string"
    && (candidate["avatarId"] === undefined || isAvatarId(candidate["avatarId"]));
}

export async function getCurrentUser(request: Request = fetch): Promise<AuthUser | null> {
  const response = await request("/api/auth/me", { credentials: "include" });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Unable to load the current user");

  const user: unknown = await response.json();
  if (!isAuthUser(user)) throw new Error("Invalid current-user response");
  return user;
}

export async function logout(request: Request = fetch): Promise<void> {
  const response = await request("/api/auth/logout", {
    method: "POST",
    credentials: "include",
  });
  if (!response.ok) throw new Error("Unable to sign out");
}

/** Sign-in methods the backend offers: GitHub OAuth and/or local demo accounts (DEMO_LOGIN). */
export interface AuthMethods {
  github: boolean;
  demo: boolean;
}

export const authMethodsKey = ["auth-methods"] as const;
export const DEMO_ACCOUNTS = [
  { key: "student", label: "Демо-студент" },
  { key: "athlete", label: "Демо-спортсмен" },
] as const;
export type DemoAccountKey = (typeof DEMO_ACCOUNTS)[number]["key"];

export async function getAuthMethods(request: Request = fetch): Promise<AuthMethods> {
  const response = await request("/api/auth/options", { credentials: "include" });
  if (!response.ok) throw new Error("Unable to load sign-in options");
  const value: unknown = await response.json();
  if (!value || typeof value !== "object") throw new Error("Invalid sign-in options response");
  const candidate = value as Record<string, unknown>;
  if (typeof candidate["github"] !== "boolean" || typeof candidate["demo"] !== "boolean") throw new Error("Invalid sign-in options response");
  return { github: candidate["github"], demo: candidate["demo"] };
}

export async function demoLogin(account: DemoAccountKey, request: Request = fetch): Promise<AuthUser> {
  const response = await request("/api/auth/demo", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ account }),
  });
  if (!response.ok) throw new Error("Demo sign-in failed");
  const user: unknown = await response.json();
  if (!isAuthUser(user)) throw new Error("Invalid demo sign-in response");
  return user;
}
