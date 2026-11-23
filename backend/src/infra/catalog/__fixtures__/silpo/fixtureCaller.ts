// Test helper: a SilpoToolCaller that answers with the responses recorded during the spike
// (docs/silpo-mcp-spike.md), so adapter tests and the port contract run without network or tokens.

import { readFileSync } from "node:fs";
import { SilpoToolError, type SilpoReadTool, type SilpoToolCaller } from "../../silpo/SilpoMcpClient.js";

const load = (file: string): { _meta: { input: Record<string, unknown> }; response: Record<string, unknown> } =>
  JSON.parse(readFileSync(new URL(`./${file}`, import.meta.url), "utf8"));

const words = (value: string) => value.toLocaleLowerCase("uk").split(/\s+/).filter(Boolean).sort().join(" ");

export const SILPO_FIXTURE_BRANCH = "1ed43e73-051b-6842-a111-a5ad042eb496";
export const SILPO_CHICKEN = { id: "1edb8520-c230-619e-9a23-b5cfa3b7b301", slug: "kuriache-file-domashnie-549339" };
export const SILPO_MILK = { id: "1ed07691-5223-6a66-9ece-dd63763181f9", slug: "moloko-pasteryzovane-ferma-2-5-837449" };

export class FixtureSilpoCaller implements SilpoToolCaller {
  readonly calls: Array<{ tool: SilpoReadTool; args: Record<string, unknown> }> = [];

  async call(tool: SilpoReadTool, args: Record<string, unknown>): Promise<unknown> {
    this.calls.push({ tool, args });
    switch (tool) {
      case "silpo_list_branches":
        return load("list-branches.json").response;
      case "silpo_get_time_slots":
        return load("time-slots.json").response;
      case "silpo_find_products_batch": {
        const recorded = load("find-products-batch.json").response as { queries: Array<{ query: string; products: unknown[] }> };
        const requested = (args["products"] as string[]) ?? [];
        return {
          success: true,
          queries: requested.map((query) => ({
            query,
            products: recorded.queries.find((item) => words(item.query) === words(query))?.products ?? [],
          })),
        };
      }
      case "silpo_get_product_details": {
        if (args["slug"] === SILPO_CHICKEN.slug) return load("product-details-weighted.json").response;
        if (args["slug"] === SILPO_MILK.slug) return load("product-details-packaged.json").response;
        throw new SilpoToolError(tool, "Product not found");
      }
      case "silpo_get_similar_products":
        if (args["slug"] !== SILPO_MILK.slug && args["slug"] !== SILPO_CHICKEN.slug) throw new SilpoToolError(tool, "Product not found");
        return load("similar-products.json").response;
      case "silpo_get_replacements":
        return load("replacements.json").response;
    }
  }
}
