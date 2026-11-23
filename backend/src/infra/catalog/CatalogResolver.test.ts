import { describe, expect, it, vi } from "vitest";
import { createCatalogResolver } from "./CatalogResolver.js";
import { MockCatalogAdapter } from "./MockCatalogAdapter.js";

const user = "3f2a1b0c-9d8e-4a7b-8c6d-5e4f3a2b1c0d";

describe("createCatalogResolver (ADR-0009)", () => {
  it("uses the mock catalog marked as demo data when the provider is mock", async () => {
    const silpo = { forUser: vi.fn() };
    const context = await createCatalogResolver({ provider: "mock", silpo })(user);
    expect(context).toMatchObject({ provider: "mock", isDemoData: true });
    expect(silpo.forUser).not.toHaveBeenCalled();
  });

  it("uses the user's Silpo catalog when it is linked", async () => {
    const own = new MockCatalogAdapter();
    const context = await createCatalogResolver({ provider: "silpo", silpo: { forUser: async () => own } })(user);
    expect(context).toEqual({ catalog: own, provider: "silpo", isDemoData: false });
  });

  it("falls back to demo data, not an error, when Silpo is not linked or not configured", async () => {
    expect(await createCatalogResolver({ provider: "silpo", silpo: { forUser: async () => null } })(user)).toMatchObject({ provider: "mock", isDemoData: true });
    expect(await createCatalogResolver({ provider: "silpo", silpo: null })(user)).toMatchObject({ provider: "mock", isDemoData: true });
  });
});
