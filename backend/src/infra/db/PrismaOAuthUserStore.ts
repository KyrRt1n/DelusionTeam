import type { PrismaClient } from "@prisma/client";
import { randomInt } from "node:crypto";
import { AVATAR_IDS, isAvatarId, type AvatarId } from "../../domain/profile/avatar.js";

const accountSelection = { id: true, displayName: true, avatarId: true } as const;
const randomAvatar = (): AvatarId => AVATAR_IDS[randomInt(AVATAR_IDS.length)]!;

export interface OAuthUserStore {
  upsertGitHubUser(githubId: string, displayName: string): Promise<{ id: string; displayName: string }>;
  findById(userId: string): Promise<{ id: string; displayName: string; avatarId?: AvatarId } | null>;
}

export class PrismaOAuthUserStore implements OAuthUserStore {
  constructor(private readonly client: Pick<PrismaClient, "user">) {}

  async upsertGitHubUser(githubId: string, displayName: string): Promise<{ id: string; displayName: string }> {
    return this.client.user.upsert({
      where: { githubId },
      create: { githubId, displayName, avatarId: randomAvatar() },
      update: { displayName },
      select: { id: true, displayName: true },
    });
  }

  async findById(userId: string): Promise<{ id: string; displayName: string; avatarId: AvatarId } | null> {
    let account = await this.client.user.findUnique({ where: { id: userId }, select: accountSelection });
    if (!account) return null;
    if (!isAvatarId(account.avatarId)) {
      // Compare-and-set preserves a concurrent initial assignment or explicit choice.
      await this.client.user.updateMany({
        where: { id: userId, avatarId: account.avatarId },
        data: { avatarId: randomAvatar() },
      });
      account = await this.client.user.findUnique({ where: { id: userId }, select: accountSelection });
    }
    if (!account) return null;
    if (!isAvatarId(account.avatarId)) throw new Error("Unable to initialize account avatar");
    return { ...account, avatarId: account.avatarId };
  }

  async setAvatar(userId: string, avatarId: AvatarId): Promise<boolean> {
    const result = await this.client.user.updateMany({ where: { id: userId }, data: { avatarId } });
    return result.count === 1;
  }
}
