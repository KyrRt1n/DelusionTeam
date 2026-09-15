// app.ts — Fastify instance assembly and route registration.
// TODO [repo-init]: stub only. Full setup in Week 2.

import Fastify from "fastify";
import { healthRoutes } from "./http/routes/health.js";
import { preferencesRoutes } from "./http/routes/preferences.js";
import { branchesRoutes } from "./http/routes/branches.js";
import { mealPlansRoutes } from "./http/routes/mealPlans.js";

export function buildApp() {
  const app = Fastify({ logger: true });

  void app.register(healthRoutes);
  void app.register(preferencesRoutes);
  void app.register(branchesRoutes);
  void app.register(mealPlansRoutes);

  return app;
}
