// errorHandler.ts — root error handler: every error a route does not handle itself leaves in the single
// { error: { code, message } } format (docs/technical-contracts.md). Internal messages never reach the client.

import type { FastifyInstance } from "fastify";

export function registerRootErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    const status = typeof error.statusCode === "number" ? error.statusCode : 500;
    if (status >= 400 && status < 500) {
      // Fastify's own 4xx (malformed JSON, wrong content type, body too large): the request is invalid.
      return reply.code(status === 415 ? 415 : 400).send({ error: { code: "VALIDATION_FAILED", message: "Invalid request" } });
    }
    request.log.error({ err: error }, "request failed");
    return reply.code(500).send({ error: { code: "INTERNAL_ERROR", message: "Unexpected server error" } });
  });
}
