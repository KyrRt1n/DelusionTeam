// PrismaSilpoConnectionStore — the SilpoConnection row of a user (ADR-0009). Stores only encrypted tokens.

import type { PrismaClient } from "@prisma/client";

export interface StoredSilpoConnection {
  userId: string;
  accessTokenEnc: string;
  refreshTokenEnc: string | null;
  expiresAt: Date;
}

export interface SilpoConnectionStore {
  find(userId: string): Promise<StoredSilpoConnection | null>;
  upsert(connection: StoredSilpoConnection): Promise<void>;
  delete(userId: string): Promise<void>;
  /** compare-and-delete: removes the row only if it still holds this access token */
  deleteIfUnchanged(userId: string, accessTokenEnc: string): Promise<void>;
}

export class PrismaSilpoConnectionStore implements SilpoConnectionStore {
  constructor(private readonly client: Pick<PrismaClient, "silpoConnection">) {}

  async find(userId: string): Promise<StoredSilpoConnection | null> {
    const row = await this.client.silpoConnection.findUnique({ where: { userId } });
    return row ? { userId: row.userId, accessTokenEnc: row.accessTokenEnc, refreshTokenEnc: row.refreshTokenEnc, expiresAt: row.expiresAt } : null;
  }

  async upsert(connection: StoredSilpoConnection): Promise<void> {
    const data = {
      accessTokenEnc: connection.accessTokenEnc,
      refreshTokenEnc: connection.refreshTokenEnc,
      expiresAt: connection.expiresAt,
    };
    await this.client.silpoConnection.upsert({ where: { userId: connection.userId }, create: { userId: connection.userId, ...data }, update: data });
  }

  async delete(userId: string): Promise<void> {
    await this.client.silpoConnection.deleteMany({ where: { userId } });
  }

  async deleteIfUnchanged(userId: string, accessTokenEnc: string): Promise<void> {
    await this.client.silpoConnection.deleteMany({ where: { userId, accessTokenEnc } });
  }
}
