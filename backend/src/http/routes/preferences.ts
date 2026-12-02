import type { FastifyInstance, FastifyRequest } from "fastify";
import { computeDailyNutritionTarget, toPromptNutritionTargets } from "../../domain/nutrition/NutritionCalculator.js";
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

  // US-3.3b / US-3.5: the daily target of an UNSAVED profile draft (BMR -> TDEE -> goal -> macros), so the
  // profile page shows the numbers while the user edits. Same domain code as planning; nothing is stored.
  app.post("/api/preferences/nutrition-target", async (request, reply) => {
    const userId = await options.resolveUserId(request);
    if (!userId) {
      return reply.code(401).send({ error: { code: "AUTH_EXPIRED", message: "Sign in required" } });
    }
    const parsed = UserProfileUpdateSchema.omit({ userId: true, updatedAt: true }).safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: { code: "VALIDATION_FAILED", message: "Invalid preferences" } });
    }
    const target = computeDailyNutritionTarget({ ...parsed.data, userId, updatedAt: new Date().toISOString() });
    return reply.send(toPromptNutritionTargets(target));
  });
}
