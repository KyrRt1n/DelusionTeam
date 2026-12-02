import Fastify, { type FastifyInstance } from "fastify";
import { describe, expect, it } from "vitest";
import { ProfileService, type ProfileRepository } from "../domain/profile/ProfileService.js";
import { registerRootErrorHandler } from "./errorHandler.js";
import { preferencesRoutes } from "./routes/preferences.js";

const userId = "3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d";
const internal = "Invalid `prisma.userProfile.findUnique()` invocation: Can't reach database server at db.internal:5432";

const failingRepository: ProfileRepository = {
  findByUserId: async () => Promise.reject(new Error(internal)),
  save: async () => Promise.reject(new Error(internal)),
};

function build(): FastifyInstance {
  const app = Fastify({ logger: false });
  registerRootErrorHandler(app);
  void app.register(preferencesRoutes, { service: new ProfileService(failingRepository), resolveUserId: async () => userId });
  void app.register(async (child) => {
    child.setErrorHandler((_error, _request, reply) => reply.code(424).send({ error: { code: "PROVIDER_UNAVAILABLE", message: "own" } }));
    child.get("/api/own", async () => Promise.reject(new Error("boom")));
  });
  return app;
}

describe("root error handler", () => {
  it("hides internal messages on 5xx and uses the single error format", async () => {
    const app = build();
    const response = await app.inject({ method: "GET", url: "/api/preferences" });
    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({ error: { code: "INTERNAL_ERROR", message: "Unexpected server error" } });
    expect(response.body).not.toContain("db.internal");
    await app.close();
  });

  it("maps malformed JSON to 400 VALIDATION_FAILED", async () => {
    const app = build();
    const response = await app.inject({ method: "PUT", url: "/api/preferences", headers: { "content-type": "application/json" }, payload: "{bad" });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: { code: "VALIDATION_FAILED", message: "Invalid request" } });
    await app.close();
  });

  it("maps an unsupported content type to 415 VALIDATION_FAILED", async () => {
    const app = build();
    const response = await app.inject({ method: "PUT", url: "/api/preferences", headers: { "content-type": "application/xml" }, payload: "<a/>" });
    expect(response.statusCode).toBe(415);
    expect(response.json().error.code).toBe("VALIDATION_FAILED");
    await app.close();
  });

  it("leaves a plugin's own error handler in charge", async () => {
    const app = build();
    const response = await app.inject({ method: "GET", url: "/api/own" });
    expect(response.statusCode).toBe(424);
    expect(response.json().error.message).toBe("own");
    await app.close();
  });
});
