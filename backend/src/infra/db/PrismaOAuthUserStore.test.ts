import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { PrismaOAuthUserStore } from "./PrismaOAuthUserStore.js";
import { AVATAR_IDS } from "../../domain/profile/avatar.js";

describe("PrismaOAuthUserStore", () => {
  it("links repeated GitHub sign-ins to the same local user", async () => {
    const user = { id: "3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d", displayName: "Artem" };
    const upsert = vi.fn().mockResolvedValue(user);
    const client = { user: { upsert } } as unknown as Pick<PrismaClient, "user">;
    const store = new PrismaOAuthUserStore(client);

    await expect(store.upsertGitHubUser("12345", "Artem")).resolves.toEqual(user);
    expect(upsert).toHaveBeenCalledWith({
      where: { githubId: "12345" },
      create: { githubId: "12345", displayName: "Artem", avatarId: expect.stringMatching(new RegExp(`^(${AVATAR_IDS.join("|")})$`)) },
      update: { displayName: "Artem" },
      select: { id: true, displayName: true },
    });
  });

  it("preserves an existing avatar without assigning a new one", async () => {
    const user = { id: "account-one", displayName: "First", avatarId: "lemon" };
    const findUnique = vi.fn().mockResolvedValue(user);
    const updateMany = vi.fn();
    const client = { user: { findUnique, updateMany } } as unknown as Pick<PrismaClient, "user">;
    await expect(new PrismaOAuthUserStore(client).findById(user.id)).resolves.toEqual(user);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("assigns a missing avatar with a compare-and-set and reads the persisted result", async () => {
    const user = { id: "account-one", displayName: "First", avatarId: null as string | null };
    const findUnique = vi.fn(async () => ({ ...user }));
    const updateMany = vi.fn(async (input: { data: { avatarId: string } }) => {
      user.avatarId = input.data.avatarId;
      return { count: 1 };
    });
    const client = { user: { findUnique, updateMany } } as unknown as Pick<PrismaClient, "user">;
    const store = new PrismaOAuthUserStore(client);
    const assigned = await store.findById(user.id);
    expect(AVATAR_IDS).toContain(assigned?.avatarId);
    expect(updateMany).toHaveBeenCalledWith({ where: { id: user.id, avatarId: null }, data: { avatarId: assigned?.avatarId } });
    await expect(store.findById(user.id)).resolves.toEqual(assigned);
    expect(updateMany).toHaveBeenCalledTimes(1);
  });

  it("keeps a concurrent explicit selection instead of returning its random candidate", async () => {
    const initial = { id: "account-one", displayName: "First", avatarId: null };
    const saved = { ...initial, avatarId: "toast" };
    const findUnique = vi.fn().mockResolvedValueOnce(initial).mockResolvedValueOnce(saved);
    const updateMany = vi.fn().mockResolvedValue({ count: 0 });
    const client = { user: { findUnique, updateMany } } as unknown as Pick<PrismaClient, "user">;
    await expect(new PrismaOAuthUserStore(client).findById(initial.id)).resolves.toEqual(saved);
    expect(updateMany.mock.calls[0]?.[0].where).toEqual({ id: initial.id, avatarId: null });
  });

  it("returns null for a missing account and scopes writes to a single owner", async () => {
    const findUnique = vi.fn().mockResolvedValue(null);
    const updateMany = vi.fn().mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const client = { user: { findUnique, updateMany } } as unknown as Pick<PrismaClient, "user">;
    const store = new PrismaOAuthUserStore(client);
    await expect(store.findById("missing")).resolves.toBeNull();
    await expect(store.setAvatar("account-one", "mushroom")).resolves.toBe(true);
    expect(updateMany).toHaveBeenCalledWith({ where: { id: "account-one" }, data: { avatarId: "mushroom" } });
    await expect(store.setAvatar("missing", "mushroom")).resolves.toBe(false);
  });
});
