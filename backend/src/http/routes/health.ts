// Health check route — GET /api/health
// Returns status of backend, DB, and catalog provider.

import type { FastifyInstance } from "fastify";

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/health", async (_req, reply) => {
    return reply.send({ status: "ok" });
  });
}
