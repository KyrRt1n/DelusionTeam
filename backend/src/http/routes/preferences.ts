import type { FastifyInstance, FastifyRequest } from "fastify";
import { ProfileService } from "../../domain/profile/ProfileService.js";
import { UserProfileUpdateSchema } from "../schemas/preferences.js";

export interface PreferencesRouteOptions {
  service: ProfileService;
  resolveUserId: (request: FastifyRequest) => Promise<string | null>;
}

export async function preferencesRoutes(
  app: FastifyInstance,
  options: PreferencesRouteOptions,
): Promise<void> {
  app.get("/api/preferences", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: { code: "AUTH_EXPIRED", message: "Sign in required" } });
    }
    const profile = await options.service.get(userId);
    if (!profile) {
      return reply.code(404).send({ error: { code: "PROFILE_NOT_FOUND", message: "Preferences not found" } });
    }
    return reply.send(profile);
  });

  app.put("/api/preferences", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: { code: "AUTH_EXPIRED", message: "Sign in required" } });
    }
    const parsed = UserProfileUpdateSchema.omit({ userId: true, updatedAt: true }).safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: { code: "VALIDATION_FAILED", message: "Invalid preferences" } });
    }
    return reply.send(await options.service.update(userId, parsed.data));
  });
}
