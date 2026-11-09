// app.ts — Fastify instance assembly and route registration.
// TODO [repo-init]: stub only. Full setup in Week 2.

import Fastify from "fastify";
import { catalogProviderFromEnv, healthRoutes } from "./http/routes/health.js";
import { accountRoutes } from "./http/routes/account.js";
import { preferencesRoutes } from "./http/routes/preferences.js";
import { branchesRoutes } from "./http/routes/branches.js";
import { mealPlansRoutes } from "./http/routes/mealPlans.js";
import { ProfileService } from "./domain/profile/ProfileService.js";
import { PrismaProfileRepository } from "./infra/db/PrismaProfileRepository.js";
import { prisma } from "./infra/db/prisma.js";
import { z } from "zod";
import { authRoutes, resolveSessionUserId, type AuthOptions } from "./http/routes/auth.js";
import { GitHubOAuthClient } from "./infra/auth/GitHubOAuthClient.js";
import { PrismaOAuthUserStore } from "./infra/db/PrismaOAuthUserStore.js";
import { BasketService } from "./domain/basket/BasketService.js";
import { CatalogMatcher } from "./domain/catalog/CatalogMatcher.js";
import { MealPlanner } from "./domain/planning/MealPlanner.js";
import { MealPlanService } from "./domain/planning/MealPlanService.js";
import { createCatalogPort } from "./infra/catalog/index.js";
import { PrismaMealPlanRepository } from "./infra/db/PrismaMealPlanRepository.js";

const AuthConfigSchema = z.object({
  GITHUB_CLIENT_ID: z.string().min(1),
  GITHUB_CLIENT_SECRET: z.string().min(1),
  AUTH_SESSION_SECRET: z.string().min(32),
  GITHUB_CALLBACK_URL: z.string().url(),
  APP_FRONTEND_URL: z.string().url(),
});

function authOptions(): AuthOptions | null {
  const parsed = AuthConfigSchema.safeParse(process.env);
  if (!parsed.success) return null;
  return {
    client: new GitHubOAuthClient(),
    users: new PrismaOAuthUserStore(prisma),
    clientId: parsed.data.GITHUB_CLIENT_ID,
    clientSecret: parsed.data.GITHUB_CLIENT_SECRET,
    callbackUrl: parsed.data.GITHUB_CALLBACK_URL,
    frontendUrl: parsed.data.APP_FRONTEND_URL,
    sessionSecret: parsed.data.AUTH_SESSION_SECRET,
  };
}

export function buildApp() {
  const app = Fastify({ logger: true });
  const auth = authOptions();

  void app.register(healthRoutes, {
    checkDb: async () => {
      await prisma.$queryRaw`SELECT 1`;
      return true;
    },
    provider: catalogProviderFromEnv,
  });
  void app.register(authRoutes, { auth });
  void app.register(accountRoutes, {
    users: new PrismaOAuthUserStore(prisma),
    resolveUserId: async (request) => resolveSessionUserId(request, auth),
  });
  void app.register(preferencesRoutes, {
    service: new ProfileService(new PrismaProfileRepository(prisma)),
    resolveUserId: async (request) => resolveSessionUserId(request, auth),
  });
  void app.register(branchesRoutes);
  const catalog = createCatalogPort();
  void app.register(mealPlansRoutes, {
    service: new MealPlanService(
      new PrismaMealPlanRepository(prisma),
      new MealPlanner(),
      new CatalogMatcher(catalog),
      new BasketService(catalog),
    ),
    profiles: new ProfileService(new PrismaProfileRepository(prisma)),
    catalog,
    resolveUserId: async (request) => resolveSessionUserId(request, auth),
  });

  return app;
}
