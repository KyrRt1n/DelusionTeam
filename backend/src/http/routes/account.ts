import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { AVATAR_IDS, type AvatarId } from "../../domain/profile/avatar.js";

const AvatarUpdateSchema = z.object({ avatarId: z.enum(AVATAR_IDS) }).strict();

interface AccountRouteOptions {
  users: { setAvatar: (userId: string, avatarId: AvatarId) => Promise<boolean> };
  resolveUserId: (request: FastifyRequest) => Promise<string | null>;
}

export async function accountRoutes(app: FastifyInstance, options: AccountRouteOptions): Promise<void> {
  app.put("/api/account/avatar", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) return reply.code(401).send({ error: { code: "AUTH_EXPIRED", message: "Sign in required" } });
    const parsed = AvatarUpdateSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: { code: "VALIDATION_FAILED", message: "Invalid avatar" } });
    const saved = await options.users.setAvatar(userId, parsed.data.avatarId);
    if (!saved) return reply.code(401).send({ error: { code: "AUTH_EXPIRED", message: "Account not found" } });
    return reply.send({ avatarId: parsed.data.avatarId });
  });
}
