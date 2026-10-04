export const avatars = [
  { id: "avocado", name: "Авокадо", background: "#e6f2da", fill: "#badb91", body: "M24 9c-5 0-5 8-9 13-7 9-3 17 9 17s16-8 9-17c-4-5-4-13-9-13Z", detail: "M20 16c1-3 2-4 4-4", faceY: 24 },
  { id: "tomato", name: "Томат", background: "#fbe4db", fill: "#eca08c", body: "M24 16c-16-6-19 17-8 22 4 2 6 1 8 0 2 1 4 2 8 0 11-5 8-28-8-22Z", detail: "M24 17V9m0 7-6-4m6 4 6-4m-6 4-4 4m4-4 4 4", faceY: 27 },
  { id: "lemon", name: "Лимон", background: "#faf0cb", fill: "#efd47c", body: "M11 23c0-4 3-5 5-7 9-9 21-3 21 5 0 6-4 12-10 14-6 3-12 1-14-4-1-2-5-3-2-8Z", detail: "M28 10c1-4 5-5 9-4-1 4-5 6-9 4Z", faceY: 24 },
  { id: "broccoli", name: "Броколі", background: "#dff0e7", fill: "#9dcbb0", body: "M20 27h8l3 12H17l3-12ZM13 28a7 7 0 0 1-2-13 7 7 0 0 1 8-6 7 7 0 0 1 12 2 7 7 0 0 1 7 11 7 7 0 0 1-7 6H13Z", detail: "M18 16c-3-1-5 1-5 3m12-7c3 0 5 2 5 4", faceY: 22 },
  { id: "mushroom", name: "Гриб", background: "#eee7df", fill: "#d3b7a3", body: "M20 24h8l3 13c-3 3-11 3-14 0l3-13ZM8 24c0-20 32-20 32 0-7 4-25 4-32 0Z", detail: "M16 19h.01m8-4h.01m8 4h.01", faceY: 32 },
  { id: "carrot", name: "Морква", background: "#f9e8d5", fill: "#edba87", body: "M16 17c4-4 13-2 16 2 4 6-12 22-16 22-3 0-6-18 0-24Z", detail: "M24 15c-6-1-8-5-7-9 5 0 8 4 7 9Zm0 0c-1-6 2-10 7-11 2 6-1 10-7 11ZM15 26l4 2m-4 5 3 1", faceY: 23 },
  { id: "pear", name: "Груша", background: "#eff1d9", fill: "#cdd693", body: "M24 12c-7 0-5 8-11 15-7 10 2 13 11 13s18-3 11-13c-6-7-4-15-11-15Z", detail: "M24 12c0-4 2-6 5-7m-4 5c3-5 7-4 10-2-2 4-6 5-10 2Z", faceY: 28 },
  { id: "egg", name: "Яйце", background: "#f5ecdc", fill: "#fffdf4", body: "M37 27c0 9-6 13-13 13s-13-4-13-13S18 8 24 8s13 10 13 19Z", detail: "M16 19c1-3 3-5 4-6", faceY: 27 },
  { id: "pepper", name: "Перець", background: "#e5eddc", fill: "#b7ce9d", body: "M24 16c-10-6-15 2-13 12 2 13 8 13 13 9 5 4 11 4 13-9 2-10-3-18-13-12Z", detail: "M24 16c0-5 2-7 5-8M16 20c-2 3-2 8 0 11m16-11c2 3 2 8 0 11", faceY: 26 },
  { id: "strawberry", name: "Полуниця", background: "#f5e1e5", fill: "#dfa0aa", body: "M24 16c-11-6-18 2-14 11 3 7 10 14 14 14s11-7 14-14c4-9-3-17-14-11Z", detail: "M24 17 17 11l7 2 5-6 1 7 6 1-12 2Zm-9 8h.01m18 0h.01m-16 7h.01m14 0h.01", faceY: 24 },
  { id: "pumpkin", name: "Гарбуз", background: "#f5e6d9", fill: "#dfaf87", body: "M24 17c-15-9-23 16-10 21 4 1 7 0 10-1 3 1 6 2 10 1 13-5 5-30-10-21Z", detail: "M24 17c-2-6 0-9 4-10m-11 13c-4 5-4 10-1 14m15-14c4 5 4 10 1 14", faceY: 27 },
  { id: "toast", name: "Тост", background: "#eee5d9", fill: "#e1c49d", body: "M13 22c-9-3-5-13 2-13h18c7 0 11 10 2 13v15H13V22Z", detail: "M18 22c-6-3-3-8 1-8h10c4 0 7 5 1 8v10H18V22Z", faceY: 25 },
] as const;

export type AvatarId = (typeof avatars)[number]["id"];

export function isAvatarId(value: unknown): value is AvatarId {
  return avatars.some((avatar) => avatar.id === value);
}

export function randomAvatar(exclude?: AvatarId): AvatarId {
  const candidates = avatars.filter((avatar) => avatar.id !== exclude);
  const sample = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
  return candidates[Math.floor((sample / 2 ** 32) * candidates.length)]!.id;
}
