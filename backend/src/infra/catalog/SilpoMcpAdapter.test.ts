import { describe, expect, it } from "vitest";
import { ProductNotFoundError, UpstreamTimeoutError } from "./errors.js";
import { FixtureSilpoCaller, SILPO_CHICKEN, SILPO_FIXTURE_BRANCH, SILPO_MILK } from "./__fixtures__/silpo/fixtureCaller.js";
import { parseProviderProductId, resetSilpoBranchCache, SilpoMcpAdapter, toProviderProductId } from "./SilpoMcpAdapter.js";
import { isRelevant, parseComposition, safeSilpoUrl, toBranch, parseDisplayRatio, parseNutrition, toPackage } from "./silpo/silpoData.js";
import { mapTransportError, readToolResult, SilpoToolError } from "./silpo/SilpoMcpClient.js";
import { AuthExpiredError, RateLimitedError } from "./errors.js";
import { StreamableHTTPError } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const now = () => new Date("2026-11-21T05:00:00.000Z");
const create = () => {
  resetSilpoBranchCache();
  const caller = new FixtureSilpoCaller();
  return { caller, adapter: new SilpoMcpAdapter(caller, now) };
};

describe("Silpo data parsing (spike §2–3)", () => {
  it("parses package content from displayRatio in every recorded format", () => {
    expect(parseDisplayRatio("840г")).toEqual({ size: 840, unit: "g" });
    expect(parseDisplayRatio("1кг")).toEqual({ size: 1, unit: "kg" });
    expect(parseDisplayRatio("0,5 л")).toEqual({ size: 0.5, unit: "l" });
    expect(parseDisplayRatio("10 шт")).toEqual({ size: 10, unit: "pcs" });
    expect(parseDisplayRatio("10шт")).toEqual({ size: 10, unit: "pcs" });
    expect(parseDisplayRatio("5*80г")).toEqual({ size: 400, unit: "g" });
  });

  it("never guesses an unknown package format", () => {
    for (const value of ["", null, undefined, "упаковка", "0г", "-5г", "12 пакетів"]) expect(parseDisplayRatio(value)).toBeNull();
  });

  it("prices a weighted product per purchase step, not per kg", () => {
    // 483.07 UAH/kg sold in 0.5 kg steps -> one "package" is 0.5 kg for 241.54 UAH
    expect(toPackage({ id: "x", name: "Філе", slug: "s", price: 483.07, available: true, weighted: true, step: 0.5, displayRatio: "100г" })).toEqual({
      size: 0.5,
      unit: "kg",
      price: 241.54,
    });
    expect(toPackage({ id: "x", name: "Філе", slug: "s", price: 483.07, available: true, weighted: true, step: null })).toBeNull();
  });

  it("parses nutrition from attributes and treats any missing value as unknown", () => {
    expect(parseNutrition({ "Енергетична цінність (кКал/кДЖ)": "53/222", "Білки (г)": 2.9, "Жири (г)": 2.5, "Вуглеводи (г)": 4.7 })).toEqual({
      kcal: 53,
      proteinG: 2.9,
      fatG: 2.5,
      carbsG: 4.7,
    });
    // the recorded chicken fillet has no carbohydrates -> unknown, never 0 (AC-US-5.4-02)
    expect(parseNutrition({ "Енергетична цінність (кКал/кДЖ)": "166/697", "Білки (г)": 20.8, "Жири (г)": 9.2 })).toBeNull();
    expect(parseNutrition(null)).toBeNull();
    expect(parseComposition({ Склад: " куряче філе 100% " })).toBe("куряче філе 100%");
    expect(parseComposition({ Країна: "Україна" })).toBeNull();
  });

  it("drops processed variants the query did not ask for (spike §3.5)", () => {
    expect(isRelevant("куряче філе", "Філе куряче копчене «Димні Традиції»")).toBe(false);
    expect(isRelevant("куряче філе", "Філе куряче Jerky в'ялене")).toBe(false);
    expect(isRelevant("помідори", "Помідори «Чудова марка» солоні")).toBe(false);
    expect(isRelevant("куряче філе", "Куряче філе домашнє")).toBe(true);
    expect(isRelevant("філе куряче копчене", "Філе куряче копчене")).toBe(true);
  });

  it("keeps the slug inside providerProductId so a stored plan works after a restart", () => {
    const id = toProviderProductId(SILPO_CHICKEN);
    expect(parseProviderProductId(id)).toEqual(SILPO_CHICKEN);
    expect(parseProviderProductId("no-separator")).toBeNull();
  });
});

describe("SilpoMcpAdapter on recorded responses", () => {
  it("searches with the self-pickup context of the first available slot", async () => {
    const { adapter, caller } = create();
    await adapter.searchProducts(SILPO_FIXTURE_BRANCH, [{ ingredientId: "i1", canonicalName: "куряче філе", amount: 400, unit: "g" }]);
    const search = caller.calls.find((call) => call.tool === "silpo_find_products_batch");
    expect(search?.args).toMatchObject({
      branchId: SILPO_FIXTURE_BRANCH,
      deliveryType: "SelfPickup",
      timeslotStart: "2026-11-21T07:00:00+00:00",
      timeslotEnd: "2026-11-21T08:30:00+00:00",
      products: ["куряче філе"],
    });
    const slots = caller.calls.find((call) => call.tool === "silpo_get_time_slots");
    expect(slots?.args).toMatchObject({ deliveryType: "SelfPickup", start: now().toISOString() });
  });

  it("returns only the relevant fresh fillet, priced per step", async () => {
    const { adapter } = create();
    const matches = await adapter.searchProducts(SILPO_FIXTURE_BRANCH, [{ ingredientId: "i1", canonicalName: "куряче філе", amount: 400, unit: "g" }]);
    expect(matches).toEqual([
      expect.objectContaining({
        ingredientId: "i1",
        providerProductId: toProviderProductId(SILPO_CHICKEN),
        name: "Куряче філе домашнє",
        packageSize: 0.5,
        packageUnit: "kg",
        price: 241.54,
        inStock: true,
      }),
    ]);
  });

  it("asks one batch for several ingredients and tags each match", async () => {
    const { adapter, caller } = create();
    const matches = await adapter.searchProducts(SILPO_FIXTURE_BRANCH, [
      { ingredientId: "eggs", canonicalName: "яйця курячі", amount: 6, unit: "pcs" },
      { ingredientId: "rice", canonicalName: "рис", amount: 200, unit: "g" },
    ]);
    expect(caller.calls.filter((call) => call.tool === "silpo_find_products_batch")).toHaveLength(1);
    expect(matches.filter((match) => match.ingredientId === "eggs").every((match) => match.packageUnit === "pcs" && match.packageSize === 10)).toBe(true);
    expect(matches.find((match) => match.name.includes("5*80") || match.packageSize === 400)?.ingredientId).toBe("rice");
  });

  it("reads details by slug: real nutrition for milk, unknown nutrition for the fillet without carbs", async () => {
    const { adapter, caller } = create();
    const milk = await adapter.getProductDetails(SILPO_FIXTURE_BRANCH, toProviderProductId(SILPO_MILK));
    expect(milk.nutritionPer100g).toEqual({ kcal: 53, proteinG: 2.9, fatG: 2.5, carbsG: 4.7 });
    expect(milk.composition).toBeNull();
    const chicken = await adapter.getProductDetails(SILPO_FIXTURE_BRANCH, toProviderProductId(SILPO_CHICKEN));
    expect(chicken.nutritionPer100g).toBeNull();
    expect(chicken.composition).toBe("куряче філе 100%");
    expect(caller.calls.filter((call) => call.tool === "silpo_get_product_details").map((call) => call.args["slug"])).toEqual([SILPO_MILK.slug, SILPO_CHICKEN.slug]);
  });

  it("adds the photo, shop link, discount and branch stock to details, per package", async () => {
    const { adapter } = create();
    const milk = await adapter.getProductDetails(SILPO_FIXTURE_BRANCH, toProviderProductId(SILPO_MILK));
    expect(milk.imageUrl).toBe("https://images.silpo.ua/v2/products/500x500/webp/99545450-5db5-4474-967e-657c8f707103.png");
    expect(milk.productUrl).toBe("https://silpo.ua/product/moloko-pasteryzovane-ferma-2-5-837449");
    expect(milk.oldPrice).toBe(74.99);
    expect(milk.stock).toEqual({ amount: 16, unit: "pcs" });
    const chicken = await adapter.getProductDetails(SILPO_FIXTURE_BRANCH, toProviderProductId(SILPO_CHICKEN));
    expect(chicken.stock).toEqual({ amount: 3, unit: "kg" });
    expect(chicken.oldPrice).toBeNull();
  });

  it("drops provider links that are not https on the expected Silpo hosts", () => {
    expect(safeSilpoUrl("https://images.silpo.ua/a.png", ["images.silpo.ua"])).toBe("https://images.silpo.ua/a.png");
    expect(safeSilpoUrl("http://images.silpo.ua/a.png", ["images.silpo.ua"])).toBeNull();
    expect(safeSilpoUrl("https://evil.example/a.png", ["images.silpo.ua"])).toBeNull();
    expect(safeSilpoUrl("javascript:alert(1)", ["images.silpo.ua"])).toBeNull();
    expect(safeSilpoUrl("https://user:pass@images.silpo.ua/a.png", ["images.silpo.ua"])).toBeNull();
    expect(safeSilpoUrl(null, ["images.silpo.ua"])).toBeNull();
  });

  it("keeps valid branch coordinates for picking central stores and drops broken ones", () => {
    const base = { branchId: "b1", address: "вул. Хрещатик, 1", city: "Київ", hasPickup: true };
    expect(toBranch({ ...base, latitude: "50.4475000000", longitude: "30.5225000000" }).location).toEqual({ latitude: 50.4475, longitude: 30.5225 });
    expect(toBranch({ ...base, latitude: null, longitude: "30.5" }).location).toBeUndefined();
    expect(toBranch({ ...base, latitude: "abc", longitude: "30.5" }).location).toBeUndefined();
    expect(toBranch({ ...base, latitude: "0", longitude: "0" }).location).toBeUndefined();
    expect(toBranch({ ...base, latitude: 120, longitude: 30 }).location).toBeUndefined();
  });

  it("maps an unknown product to ProductNotFoundError instead of an outage", async () => {
    const { adapter } = create();
    await expect(adapter.getProductDetails(SILPO_FIXTURE_BRANCH, "id:unknown-slug")).rejects.toBeInstanceOf(ProductNotFoundError);
    await expect(adapter.findReplacements(SILPO_FIXTURE_BRANCH, "not-an-id")).rejects.toBeInstanceOf(ProductNotFoundError);
  });

  it("finds similar products as replacement candidates", async () => {
    const { adapter } = create();
    const replacements = await adapter.findReplacements(SILPO_FIXTURE_BRANCH, toProviderProductId(SILPO_MILK));
    expect(replacements.map((product) => product.name)).toEqual([
      "Молоко пастеризоване Organic Milk органічне 3,5% пляшка",
      "Молоко пастеризоване Organic Milk органічне 2,5% пляшка",
    ]);
    expect(replacements.every((product) => product.packageSize === 900 && product.packageUnit === "g")).toBe(true);
  });

  it("lists pickup branches and filters them by address", async () => {
    const { adapter } = create();
    expect(await adapter.listBranches({})).toHaveLength(3);
    expect((await adapter.listBranches({ addressText: "бережанська" })).every((branch) => branch.displayName.includes("Бережанська"))).toBe(true);
    expect(await adapter.listBranches({ branchId: SILPO_FIXTURE_BRANCH })).toEqual([
      { branchId: SILPO_FIXTURE_BRANCH, displayName: "Сільпо, просп. Володимира Івасюка, 46", cityOrDistrict: "Київ", deliveryTypes: ["pickup"], location: { latitude: 50.52022, longitude: 30.51452 } },
    ]);
  });

  it("reports a provider problem when no pickup slot is available or a response has an unexpected shape", async () => {
    const noSlots = new SilpoMcpAdapter({ call: async () => ({ success: true, slots: [{ start: "a", end: "b", available: false }] }) }, now);
    await expect(noSlots.searchProducts("b", [{ ingredientId: "i", canonicalName: "рис", amount: 1, unit: "g" }])).rejects.toBeInstanceOf(UpstreamTimeoutError);
    resetSilpoBranchCache();
    const malformed = new SilpoMcpAdapter({ call: async () => ({ success: true, branches: [{ nope: 1 }] }) }, now);
    await expect(malformed.listBranches({})).rejects.toBeInstanceOf(UpstreamTimeoutError);
  });

  it("never writes to the Silpo cart (Safe-Write is Post-MVP)", async () => {
    const { adapter, caller } = create();
    await expect(adapter.addItemsToCart(SILPO_FIXTURE_BRANCH, null, [{ providerProductId: "x", quantity: 1 }], true)).rejects.toThrow(/Post-MVP/);
    expect(caller.calls).toEqual([]);
  });
});

describe("SilpoMcpClient helpers", () => {
  it("reads JSON text results and rejects tool errors", () => {
    expect(readToolResult("t", { content: [{ type: "text", text: '{"success":true}' }] })).toEqual({ success: true });
    expect(() => readToolResult("t", { isError: true, content: [{ type: "text", text: "Product not found" }] })).toThrow(SilpoToolError);
    expect(() => readToolResult("t", { content: [{ type: "text", text: "not json" }] })).toThrow(SilpoToolError);
    expect(() => readToolResult("t", { content: [] })).toThrow(SilpoToolError);
  });

  it("maps HTTP failures to catalog errors", () => {
    expect(mapTransportError(new StreamableHTTPError(401, "invalid_token"))).toBeInstanceOf(AuthExpiredError);
    expect(mapTransportError(new StreamableHTTPError(429, "slow down"))).toBeInstanceOf(RateLimitedError);
    expect(mapTransportError(new StreamableHTTPError(502, "bad gateway"))).toBeInstanceOf(UpstreamTimeoutError);
    expect(mapTransportError(new Error("socket hang up"))).toBeInstanceOf(UpstreamTimeoutError);
  });
});

describe("SilpoMcpAdapter review regressions", () => {
  it("maps a tool error during search to a provider outage (424), not a server error", async () => {
    resetSilpoBranchCache();
    const adapter = new SilpoMcpAdapter(
      {
        call: async (tool) => {
          if (tool === "silpo_get_time_slots") return { success: true, slots: [{ start: "a", end: "b", available: true }] };
          throw new SilpoToolError(tool, "internal");
        },
      },
      now,
    );
    await expect(adapter.searchProducts("b", [{ ingredientId: "i", canonicalName: "рис", amount: 1, unit: "g" }])).rejects.toBeInstanceOf(UpstreamTimeoutError);
    await expect(adapter.listBranches({})).rejects.toBeInstanceOf(UpstreamTimeoutError);
  });
});
