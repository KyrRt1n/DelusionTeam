import Fastify from "fastify";
import { afterAll, describe, expect, it } from "vitest";
import type { Branch, StoreCatalogPort } from "../../domain/ports/StoreCatalogPort.js";
import { createSession, readSession } from "../../infra/auth/session.js";
import { createCatalogResolver } from "../../infra/catalog/CatalogResolver.js";
import { RateLimitedError, UpstreamTimeoutError } from "../../infra/catalog/errors.js";
import { MockCatalogAdapter } from "../../infra/catalog/MockCatalogAdapter.js";
import { branchesRoutes } from "./branches.js";

const user = "3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d";
const secret = "test-secret-with-at-least-thirty-two-characters";
const cookie = { cookie: `cooksi_session=${createSession(user, secret)}` };

function build(catalog: StoreCatalogPort = new MockCatalogAdapter()) {
  const app = Fastify({ logger: false });
  app.register(branchesRoutes, {
    resolveCatalog: createCatalogResolver({ provider: "mock", mock: catalog }),
    resolveUserId: async (request) => readSession(request, secret),
  });
  return app;
}

const app = build();
afterAll(() => app.close());

describe("GET /api/branches", () => {
  it("requires a session", async () => {
    const response = await app.inject({ method: "GET", url: "/api/branches" });
    expect(response.statusCode).toBe(401);
    expect(response.json().error.code).toBe("AUTH_EXPIRED");
  });

  it("without a query lists only the central branches, without coordinates, and searches the rest", async () => {
    const branches: Branch[] = [
      { branchId: "obolon", displayName: "Сільпо, Оболонь", cityOrDistrict: "Київ", deliveryTypes: ["pickup"], location: { latitude: 50.5202, longitude: 30.5145 } },
      { branchId: "lviv", displayName: "Сільпо, Львів", cityOrDistrict: "Львів", deliveryTypes: ["pickup"], location: { latitude: 49.8397, longitude: 24.0297 } },
      { branchId: "khreshchatyk", displayName: "Сільпо, Хрещатик", cityOrDistrict: "Київ", deliveryTypes: ["pickup"], location: { latitude: 50.4475, longitude: 30.5225 } },
      { branchId: "pechersk", displayName: "Сільпо, Печерськ", cityOrDistrict: "Київ", deliveryTypes: ["pickup"], location: { latitude: 50.4378, longitude: 30.5412 } },
    ];
    const many = build(new MockCatalogAdapter(undefined, branches));
    const central = await many.inject({ method: "GET", url: "/api/branches", headers: cookie });
    const body = central.json() as Array<Record<string, unknown>>;
    expect(body.map((branch) => branch["branchId"])).toEqual(["khreshchatyk", "pechersk", "obolon"]);
    expect(body.every((branch) => !("location" in branch))).toBe(true);
    const found = await many.inject({ method: "GET", url: `/api/branches?query=${encodeURIComponent("Львів")}`, headers: cookie });
    expect((found.json() as Branch[]).map((branch) => branch.branchId)).toEqual(["lviv"]);
    await many.close();
  });

  it("lists all branches and marks the mock catalog as demo data", async () => {
    const response = await app.inject({ method: "GET", url: "/api/branches", headers: cookie });
    expect(response.statusCode).toBe(200);
    const branches = response.json() as Branch[];
    expect(branches.map((branch) => branch.branchId)).toEqual(["vasylkivska", "antonovycha", "sahaidachnoho"]);
    expect(response.headers["x-catalog-provider"]).toBe("mock");
    expect(response.headers["x-catalog-demo"]).toBe("true");
  });

  it("filters by street or district, case-insensitively", async () => {
    const byStreet = await app.inject({ method: "GET", url: `/api/branches?query=${encodeURIComponent("сагайдачного")}`, headers: cookie });
    expect((byStreet.json() as Branch[]).map((branch) => branch.branchId)).toEqual(["sahaidachnoho"]);
    const byDistrict = await app.inject({ method: "GET", url: `/api/branches?query=${encodeURIComponent("Печерський")}`, headers: cookie });
    expect((byDistrict.json() as Branch[]).map((branch) => branch.branchId)).toEqual(["antonovycha"]);
    const none = await app.inject({ method: "GET", url: "/api/branches?query=Lviv", headers: cookie });
    expect(none.json()).toEqual([]);
  });

  it("validates the query", async () => {
    const tooLong = await app.inject({ method: "GET", url: `/api/branches?query=${"x".repeat(101)}`, headers: cookie });
    expect(tooLong.statusCode).toBe(400);
    const unknown = await app.inject({ method: "GET", url: "/api/branches?city=Kyiv", headers: cookie });
    expect(unknown.statusCode).toBe(400);
    expect(unknown.json().error.code).toBe("VALIDATION_FAILED");
  });

  it("maps catalog failures to 424 and 429", async () => {
    const failing = (error: Error): StoreCatalogPort => {
      const base = new MockCatalogAdapter();
      return Object.assign(Object.create(base) as StoreCatalogPort, { listBranches: () => Promise.reject(error) });
    };
    const timeout = build(failing(new UpstreamTimeoutError()));
    expect((await timeout.inject({ method: "GET", url: "/api/branches", headers: cookie })).json().error.code).toBe("PROVIDER_UNAVAILABLE");
    const limited = build(failing(new RateLimitedError(1000)));
    expect((await limited.inject({ method: "GET", url: "/api/branches", headers: cookie })).statusCode).toBe(429);
    await Promise.all([timeout.close(), limited.close()]);
  });
});
