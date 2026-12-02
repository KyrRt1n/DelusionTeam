// SilpoMcpAdapter — StoreCatalogPort over the official Silpo MCP (ADR-0009, docs/silpo-mcp-spike.md).
// One instance per user request, created with that user's token (see SilpoConnectionService).
// Delivery context for MVP: self-pickup at the chosen branch with the nearest available time slot.
// providerProductId is "<silpo id>:<slug>": details and similar products need the slug, and keeping it
// inside the id makes a stored plan usable after a restart without any extra table.
// Cart writes stay unavailable: the schema of silpo_add_cart_products has not been captured from a raw
// tools/list, the MCP client allows read tools only, and creating a Silpo cart needs an exact address.

import type { z } from "zod";
import type {
  Branch,
  CartItem,
  CartResult,
  IngredientQuery,
  LocationQuery,
  ProductDetails,
  ProductMatch,
  StoreCatalogPort,
} from "../../domain/ports/StoreCatalogPort.js";
import { CartWriteUnsupportedError, ProductNotFoundError, UpstreamTimeoutError } from "./errors.js";
import {
  FindProductsBatchSchema,
  ListBranchesSchema,
  ProductDetailsResponseSchema,
  ReplacementsSchema,
  SimilarProductsSchema,
  TimeSlotsSchema,
  toBranch,
  toProductDetails,
  toProductMatch,
  type SilpoProduct,
} from "./silpo/silpoData.js";
import { pickRelevant, scoreRelevance } from "./silpo/relevance.js";
import type { SilpoReadTool, SilpoToolCaller } from "./silpo/SilpoMcpClient.js";
import { SilpoToolError } from "./silpo/SilpoMcpClient.js";

const DELIVERY_TYPE = "SelfPickup";
/** fuzzy search buries plain products under processed ones, so look a bit deeper before scoring */
const SEARCH_LIMIT = 20;
const MAX_QUERIES_PER_CALL = 30;
const BRANCHES_TTL_MS = 60 * 60 * 1000;
const SLOT_TTL_MS = 5 * 60 * 1000;

interface DeliveryContext {
  branchId: string;
  deliveryType: string;
  timeslotStart: string;
  timeslotEnd: string;
}

export function toProviderProductId(product: Pick<SilpoProduct, "id" | "slug">): string {
  return `${product.id}:${product.slug}`;
}

export function parseProviderProductId(value: string): { id: string; slug: string } | null {
  const index = value.indexOf(":");
  if (index <= 0 || index === value.length - 1) return null;
  return { id: value.slice(0, index), slug: value.slice(index + 1) };
}

/** A response that does not match the recorded shape is a provider problem, never trusted data. */
function parse<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (!result.success) throw new UpstreamTimeoutError();
  return result.data;
}

/** Branch lists are the same for every user: shared, refreshed hourly. */
let branchCache: { at: number; branches: Branch[] } | null = null;
export function resetSilpoBranchCache(): void {
  branchCache = null;
}

export class SilpoMcpAdapter implements StoreCatalogPort {
  private readonly slots = new Map<string, { at: number; context: Promise<DeliveryContext> }>();
  private readonly companies = new Map<string, string>();

  constructor(
    private readonly mcp: SilpoToolCaller,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async listBranches(query: LocationQuery): Promise<Branch[]> {
    const branches = await this.allBranches();
    const lower = (value: string | undefined) => value?.trim().toLocaleLowerCase("uk") || undefined;
    const city = lower(query.cityOrDistrict);
    const text = lower(query.addressText);
    return branches.filter((branch) => {
      const name = branch.displayName.toLocaleLowerCase("uk");
      const district = branch.cityOrDistrict.toLocaleLowerCase("uk");
      return (
        (query.branchId === undefined || branch.branchId === query.branchId) &&
        (!city || district.includes(city)) &&
        (!text || name.includes(text) || district.includes(text))
      );
    });
  }

  async searchProducts(branchId: string, items: IngredientQuery[]): Promise<ProductMatch[]> {
    const context = await this.delivery(branchId);
    const names = [...new Set(items.map((item) => item.canonicalName.trim()).filter(Boolean))];
    const byQuery = new Map<string, SilpoProduct[]>();
    for (let index = 0; index < names.length; index += MAX_QUERIES_PER_CALL) {
      const chunk = names.slice(index, index + MAX_QUERIES_PER_CALL);
      const raw = await this.call("silpo_find_products_batch", { ...context, products: chunk, limit: SEARCH_LIMIT });
      const parsed = parse(FindProductsBatchSchema, raw);
      parsed.queries.forEach((result, position) => {
        // The server echoes the query; fall back to the request order if it normalized the text.
        const key = chunk.includes(result.query) ? result.query : chunk[position];
        if (key) byQuery.set(key, [...(byQuery.get(key) ?? []), ...result.products]);
      });
    }

    const checkedAt = this.now().toISOString();
    return items.flatMap((item) =>
      pickRelevant(item.canonicalName, byQuery.get(item.canonicalName.trim()) ?? [], (product) => product.name)
        .flatMap((product) => {
          this.remember(product);
          const match = toProductMatch(product, item.ingredientId, checkedAt);
          return match ? [{ ...match, providerProductId: toProviderProductId(product) }] : [];
        }),
    );
  }

  async getProductDetails(branchId: string, providerProductId: string): Promise<ProductDetails> {
    const ref = parseProviderProductId(providerProductId);
    if (!ref) throw new ProductNotFoundError(providerProductId);
    const context = await this.delivery(branchId);
    const raw = await this.callOrNotFound("silpo_get_product_details", { ...context, slug: ref.slug }, providerProductId);
    const { product } = parse(ProductDetailsResponseSchema, raw);
    this.remember(product);
    const details = toProductDetails(product, this.now().toISOString());
    if (!details) throw new ProductNotFoundError(providerProductId);
    return { ...details, providerProductId: toProviderProductId(product) };
  }

  /** Similar products (alternatives for "out of stock" or "too expensive") plus picking-risk replacements. */
  async findReplacements(branchId: string, providerProductId: string, forIngredient?: string): Promise<ProductMatch[]> {
    const ref = parseProviderProductId(providerProductId);
    if (!ref) throw new ProductNotFoundError(providerProductId);
    const context = await this.delivery(branchId);
    const similar = parse(SimilarProductsSchema, 
      await this.callOrNotFound("silpo_get_similar_products", { ...context, slug: ref.slug, limit: SEARCH_LIMIT }, providerProductId),
    ).products;

    let risky: SilpoProduct[] = [];
    const companyId = this.companies.get(ref.id);
    if (companyId) {
      try {
        const parsed = parse(ReplacementsSchema, 
          await this.mcp.call("silpo_get_replacements", { branchId, companyId, deliveryType: DELIVERY_TYPE, productIds: [ref.id] }),
        );
        risky = parsed.items.flatMap((item) => item.replacements);
      } catch (error) {
        // Picking-risk replacements are optional extras; similar products are enough without them.
        if (!(error instanceof SilpoToolError)) throw error;
      }
    }

    const checkedAt = this.now().toISOString();
    const seen = new Set<string>([ref.id]);
    return [...similar, ...risky].flatMap((product) => {
      if (seen.has(product.id)) return [];
      // "Similar" in Silpo means same shelf, not same food (tomatoes in own juice -> squash caviar).
      if (forIngredient && !scoreRelevance(forIngredient, product.name).candidate) return [];
      seen.add(product.id);
      this.remember(product);
      const match = toProductMatch(product, "", checkedAt);
      return match ? [{ ...match, providerProductId: toProviderProductId(product) }] : [];
    });
  }

  addItemsToCart(_branchId: string, _cartId: string | null, _items: CartItem[], _requiresConfirmation: true): Promise<CartResult> {
    return Promise.reject(new CartWriteUnsupportedError("silpo"));
  }

  getCart(_branchId: string, _cartId: string): Promise<CartResult> {
    return Promise.reject(new CartWriteUnsupportedError("silpo"));
  }

  /** Releases the user's MCP session; the session also closes by itself when idle. */
  async close(): Promise<void> {
    await this.mcp.close?.();
  }

  private remember(product: SilpoProduct): void {
    if (product.companyId) this.companies.set(product.id, product.companyId);
  }

  private async allBranches(): Promise<Branch[]> {
    const nowMs = this.now().getTime();
    if (branchCache && nowMs - branchCache.at < BRANCHES_TTL_MS) return branchCache.branches;
    const parsed = parse(ListBranchesSchema, await this.call("silpo_list_branches", { hasPickup: true, limit: 500 }));
    branchCache = { at: nowMs, branches: parsed.branches.map(toBranch) };
    return branchCache.branches;
  }

  /** Nearest available self-pickup slot of the branch; search needs it for correct stock (spike §3.1). */
  private delivery(branchId: string): Promise<DeliveryContext> {
    const nowMs = this.now().getTime();
    const cached = this.slots.get(branchId);
    if (cached && nowMs - cached.at < SLOT_TTL_MS) return cached.context;
    const context = (async (): Promise<DeliveryContext> => {
      const parsed = parse(TimeSlotsSchema, 
        await this.call("silpo_get_time_slots", { branchId, deliveryType: DELIVERY_TYPE, start: this.now().toISOString(), limit: 20 }),
      );
      const slot = parsed.slots.find((candidate) => candidate.available);
      if (!slot) throw new UpstreamTimeoutError();
      return { branchId, deliveryType: DELIVERY_TYPE, timeslotStart: slot.start, timeslotEnd: slot.end };
    })();
    this.slots.set(branchId, { at: nowMs, context });
    context.catch(() => this.slots.delete(branchId));
    return context;
  }

  /** A tool error on a general call (search, branches, slots) means the provider cannot serve us: 424. */
  private async call(tool: SilpoReadTool, args: Record<string, unknown>): Promise<unknown> {
    try {
      return await this.mcp.call(tool, args);
    } catch (error) {
      if (error instanceof SilpoToolError) throw new UpstreamTimeoutError();
      throw error;
    }
  }

  /** A tool error for a specific product (unknown slug, no offer) means "not found", not an outage. */
  private async callOrNotFound(tool: SilpoReadTool, args: Record<string, unknown>, providerProductId: string): Promise<unknown> {
    try {
      return await this.mcp.call(tool, args);
    } catch (error) {
      if (error instanceof SilpoToolError) throw new ProductNotFoundError(providerProductId);
      throw error;
    }
  }
}
