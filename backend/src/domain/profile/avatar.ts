export const AVATAR_IDS = [
  "avocado", "tomato", "lemon", "broccoli", "mushroom", "carrot",
  "pear", "egg", "pepper", "strawberry", "pumpkin", "toast",
] as const;

export type AvatarId = (typeof AVATAR_IDS)[number];

export function isAvatarId(value: unknown): value is AvatarId {
  return AVATAR_IDS.some((id) => id === value);
}
