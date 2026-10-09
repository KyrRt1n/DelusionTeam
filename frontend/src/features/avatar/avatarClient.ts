import { isAvatarId, type AvatarId } from "./avatars.js";

type Request = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export async function saveAvatar(avatarId: AvatarId, request: Request = fetch): Promise<AvatarId> {
  const response = await request("/api/account/avatar", {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ avatarId }),
  });
  if (!response.ok) throw new Error("Unable to save the avatar");
  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !("avatarId" in result) || !isAvatarId(result.avatarId)) {
    throw new Error("Invalid avatar response");
  }
  return result.avatarId;
}
