import type { PrismaClient } from "@prisma/client";

export interface OAuthUserStore {
  upsertGitHubUser(githubId: string, displayName: string): Promise<{ id: string; displayName: string }>;
  findById(userId: string): Promise<{ id: string; displayName: string } | null>;
}

export class PrismaOAuthUserStore implements OAuthUserStore {
  constructor(private readonly client: Pick<PrismaClient, "user">) {}

  async upsertGitHubUser(githubId: string, displayName: string): Promise<{ id: string; displayName: string }> {
    return this.client.user.upsert({
      where: { githubId },
      create: { githubId, displayName },
      update: { displayName },
      select: { id: true, displayName: true },
    });
  }

  async findById(userId: string): Promise<{ id: string; displayName: string } | null> {
    return this.client.user.findUnique({ where: { id: userId }, select: { id: true, displayName: true } });
  }
}
