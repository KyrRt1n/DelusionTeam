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
