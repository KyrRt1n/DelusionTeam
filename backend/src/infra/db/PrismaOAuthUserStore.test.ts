import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { PrismaOAuthUserStore } from "./PrismaOAuthUserStore.js";

describe("PrismaOAuthUserStore", () => {
  it("links repeated GitHub sign-ins to the same local user", async () => {
    const user = { id: "3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d", displayName: "Artem" };
    const upsert = vi.fn().mockResolvedValue(user);
    const client = { user: { upsert } } as unknown as Pick<PrismaClient, "user">;
    const store = new PrismaOAuthUserStore(client);

    await expect(store.upsertGitHubUser("12345", "Artem")).resolves.toEqual(user);
    expect(upsert).toHaveBeenCalledWith({
      where: { githubId: "12345" },
      create: { githubId: "12345", displayName: "Artem" },
      update: { displayName: "Artem" },
      select: { id: true, displayName: true },
    });
  });
});
