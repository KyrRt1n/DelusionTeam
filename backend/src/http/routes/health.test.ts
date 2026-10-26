import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { healthRoutes, type HealthOptions } from "./health.js";

async function getHealth(options: HealthOptions) {
  const app = Fastify();
  await app.register(healthRoutes, options);
  const response = await app.inject({ method: "GET", url: "/api/health" });
  await app.close();
  return response;
}

describe("GET /api/health", () => {
  it("reports ok, provider and a reachable database", async () => {
    const response = await getHealth({ checkDb: async () => true, provider: () => "mock" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok", provider: "mock", db: true });
  });

  it("stays 200 and reports db=false when the database check fails", async () => {
    const response = await getHealth({
      checkDb: async () => {
        throw new Error("connection refused");
      },
      provider: () => "silpo",
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok", provider: "silpo", db: false });
  });

  it("reports db=false when the database check hangs", async () => {
    const response = await getHealth({
      checkDb: () => new Promise<boolean>(() => undefined),
      provider: () => "mock",
      dbTimeoutMs: 20,
    });

    expect(response.json()).toMatchObject({ db: false });
  });
});
