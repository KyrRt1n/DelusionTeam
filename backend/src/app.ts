// app.ts — Fastify instance assembly and route registration.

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
import { authRoutes, resolveExistingUserId, resolveSessionUserId, type AuthOptions } from "./http/routes/auth.js";
import { randomBytes } from "node:crypto";
import { demoLoginEnabled } from "./infra/auth/demoAccounts.js";
import { GitHubOAuthClient } from "./infra/auth/GitHubOAuthClient.js";
import { PrismaOAuthUserStore } from "./infra/db/PrismaOAuthUserStore.js";
import { MealPlanner } from "./domain/planning/MealPlanner.js";
import { MealPlanService } from "./domain/planning/MealPlanService.js";
import { AuditService } from "./domain/audit/AuditService.js";
import { createCatalogResolver } from "./infra/catalog/CatalogResolver.js";
import { DEFAULT_SILPO_MCP_URL, SilpoMcpClient } from "./infra/catalog/silpo/SilpoMcpClient.js";
import { PrismaSilpoConnectionStore } from "./infra/db/PrismaSilpoConnectionStore.js";
import { SilpoConnectionService } from "./infra/silpo/SilpoConnectionService.js";
import { SilpoOAuthClient } from "./infra/silpo/SilpoOAuthClient.js";
import { parseTokenKey } from "./infra/silpo/tokenCrypto.js";
import { silpoRoutes } from "./http/routes/silpo.js";
import { registerRootErrorHandler } from "./http/errorHandler.js";
import { PrismaMealPlanRepository } from "./infra/db/PrismaMealPlanRepository.js";
import { PrismaRecipeRepository } from "./infra/db/PrismaRecipeRepository.js";
import { MockCatalogAdapter } from "./infra/catalog/MockCatalogAdapter.js";
import { LlmClient } from "./infra/llm/LlmClient.js";

const AuthConfigSchema = z.object({
  GITHUB_CLIENT_ID: z.string().min(1),
  GITHUB_CLIENT_SECRET: z.string().min(1),
  AUTH_SESSION_SECRET: z.string().min(32),
  GITHUB_CALLBACK_URL: z.string().url(),
  APP_FRONTEND_URL: z.string().url(),
});

function authOptions(): AuthOptions | null {
  const demoLogin = demoLoginEnabled();
  const parsed = AuthConfigSchema.safeParse(process.env);
  if (parsed.success) {
    return {
      client: new GitHubOAuthClient(),
      users: new PrismaOAuthUserStore(prisma),
      clientId: parsed.data.GITHUB_CLIENT_ID,
      clientSecret: parsed.data.GITHUB_CLIENT_SECRET,
      callbackUrl: parsed.data.GITHUB_CALLBACK_URL,
      frontendUrl: parsed.data.APP_FRONTEND_URL,
      sessionSecret: parsed.data.AUTH_SESSION_SECRET,
      demoLogin,
    };
  }
  if (!demoLogin) return null;
  // Demo-only local run without a GitHub OAuth App. Without AUTH_SESSION_SECRET sessions are signed with a
  // per-process key, so a backend restart signs everyone out — acceptable for a local demo.
  const secret = process.env["AUTH_SESSION_SECRET"];
  return {
    client: new GitHubOAuthClient(),
    users: new PrismaOAuthUserStore(prisma),
    clientId: "",
    clientSecret: "",
    callbackUrl: "",
    frontendUrl: process.env["APP_FRONTEND_URL"] || "http://localhost:5173/",
    sessionSecret: secret && secret.length >= 32 ? secret : randomBytes(32).toString("hex"),
    githubEnabled: false,
    demoLogin: true,
  };
}

const SilpoConfigSchema = z.object({
  SILPO_MCP_URL: z.string().url().default(DEFAULT_SILPO_MCP_URL),
  SILPO_OAUTH_CLIENT_ID: z.string().min(1),
  SILPO_OAUTH_REDIRECT_URI: z.string().url(),
  SILPO_TOKEN_ENC_KEY: z.string().min(1),
});

/** Silpo linking works only with CATALOG_PROVIDER=silpo, a configured sign-in and complete Silpo settings. */
function silpoConnections(auth: AuthOptions | null): SilpoConnectionService | null {
  if (!auth || catalogProviderFromEnv() !== "silpo") return null;
  const parsed = SilpoConfigSchema.safeParse({ ...process.env, SILPO_MCP_URL: process.env["SILPO_MCP_URL"] || undefined });
  if (!parsed.success) return null;
  let key: Buffer;
  try {
    key = parseTokenKey(parsed.data.SILPO_TOKEN_ENC_KEY);
  } catch {
    return null;
  }
  const mcpUrl = parsed.data.SILPO_MCP_URL;
  return new SilpoConnectionService(
    new PrismaSilpoConnectionStore(prisma),
    new SilpoOAuthClient({ mcpUrl, clientId: parsed.data.SILPO_OAUTH_CLIENT_ID, redirectUri: parsed.data.SILPO_OAUTH_REDIRECT_URI }),
    key,
    (token) => new SilpoMcpClient(token, mcpUrl),
  );
}

export function buildApp() {
  const app = Fastify({ logger: true });
  const auth = authOptions();
  // Routes without their own handler (preferences, auth, account) inherit this one; plugins that set
  // their own (meal plans, branches, silpo) keep it.
  registerRootErrorHandler(app);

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
  const profiles = new ProfileService(new PrismaProfileRepository(prisma));
  void app.register(preferencesRoutes, {
    service: profiles,
    resolveUserId: (request) => resolveExistingUserId(request, auth),
  });
  const silpo = silpoConnections(auth);
  if (catalogProviderFromEnv() === "silpo" && !silpo) {
    app.log.warn("CATALOG_PROVIDER=silpo but Silpo linking is not configured: every user plans with demo data");
  }
  const mock = new MockCatalogAdapter();
  const resolveCatalog = createCatalogResolver({ provider: catalogProviderFromEnv(), silpo, mock });
  void app.register(silpoRoutes, {
    silpo,
    resolveUserId: (request) => resolveExistingUserId(request, auth),
    sessionSecret: auth?.sessionSecret ?? null,
    frontendUrl: auth?.frontendUrl ?? null,
  });
  void app.register(branchesRoutes, {
    resolveCatalog,
    resolveUserId: (request) => resolveExistingUserId(request, auth),
  });
  const plans = new PrismaMealPlanRepository(prisma);
  const recipes = new PrismaRecipeRepository(prisma);
  const generator = new LlmClient({
    binaryPath: process.env.COOKSI_CODEX_BIN ?? "",
    codexHome: process.env.COOKSI_CODEX_HOME ?? "",
    modelId: process.env.COOKSI_CODEX_MODEL || "codex",
    reasoningEffort: process.env.COOKSI_CODEX_EFFORT || undefined,
  });
  const audit = new AuditService((entry) => app.log.info(entry, entry.event));
  void app.register(mealPlansRoutes, {
    service: new MealPlanService(
      plans,
      new MealPlanner(),
      resolveCatalog,
      undefined,
      undefined,
      {
        loadRecipes: () => recipes.listReady(),
        history: (userId) => plans.recipeHistory(userId),
        vocabulary: (branchId) => (mock.hasBranch(branchId) ? mock.recipeVocabulary(branchId) : mock.defaultRecipeVocabulary()),
        generator,
      },
      audit,
    ),
    profiles,
    resolveUserId: (request) => resolveExistingUserId(request, auth),
  });

  return app;
}
