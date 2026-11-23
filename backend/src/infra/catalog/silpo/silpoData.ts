// Zod schemas and pure mapping of official Silpo MCP tool results (docs/silpo-mcp-spike.md).
// MCP responses are external data: everything is validated here and product texts are never treated
// as instructions. Prices are in hryvnia; for weighted goods `price` is per 1 kg and `step` is in kg.

import { z } from "zod";
import type { Branch, NutritionInfo, ProductDetails, ProductMatch, Unit } from "../../../domain/ports/StoreCatalogPort.js";

export const SilpoProductSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    slug: z.string().min(1),
    price: z.number().nonnegative(),
    available: z.boolean(),
    weighted: z.boolean().optional().default(false),
    step: z.number().positive().nullable().optional(),
    displayRatio: z.string().nullable().optional(),
    ratio: z.string().nullable().optional(),
    companyId: z.string().min(1).nullable().optional(),
    stock: z.number().nullable().optional(),
    oldPrice: z.number().nullable().optional(),
    image: z.string().nullable().optional(),
    url: z.string().nullable().optional(),
    hasOfferAtBranch: z.boolean().optional(),
    attributes: z.record(z.union([z.string(), z.number(), z.null()])).nullable().optional(),
  })
  .passthrough();
export type SilpoProduct = z.infer<typeof SilpoProductSchema>;

export const FindProductsBatchSchema = z.object({
  success: z.literal(true),
  queries: z.array(z.object({ query: z.string(), products: z.array(SilpoProductSchema) })),
});

export const ProductDetailsResponseSchema = z.object({ success: z.literal(true), product: SilpoProductSchema });
export const SimilarProductsSchema = z.object({ success: z.literal(true), products: z.array(SilpoProductSchema) });
export const ReplacementsSchema = z.object({
  success: z.literal(true),
  items: z.array(z.object({ replacements: z.array(SilpoProductSchema).optional().default([]) }).passthrough()),
});

export const SilpoBranchSchema = z
  .object({
    branchId: z.string().min(1),
    companyId: z.string().min(1).nullable().optional(),
    city: z.string().nullable().optional(),
    address: z.string().min(1),
    hasPickup: z.boolean().nullable().optional(),
    latitude: z.union([z.string(), z.number()]).nullable().optional(),
    longitude: z.union([z.string(), z.number()]).nullable().optional(),
  })
  .passthrough();
export const ListBranchesSchema = z.object({
  success: z.literal(true),
  branches: z.array(SilpoBranchSchema),
  meta: z.object({ total: z.number().int().nonnegative() }).passthrough().optional(),
});

export const TimeSlotsSchema = z.object({
  success: z.literal(true),
  slots: z.array(z.object({ start: z.string().min(1), end: z.string().min(1), available: z.boolean() }).passthrough()),
});

export interface PackageInfo {
  size: number;
  unit: Unit;
}

const UNIT_ALIASES: Readonly<Record<string, Unit>> = {
  г: "g",
  гр: "g",
  кг: "kg",
  мл: "ml",
  л: "l",
  шт: "pcs",
};

/**
 * Content of one sale unit from `displayRatio`: "840г", "1 кг", "0,5 л", "10 шт", "10шт", "5*80г" (multipack).
 * Returns null for anything else — the product is then skipped, never guessed.
 */
export function parseDisplayRatio(value: string | null | undefined): PackageInfo | null {
  if (!value) return null;
  const text = value.trim().toLocaleLowerCase("uk").replace(",", ".");
  const match = /^(?:(\d+)\s*[*x×]\s*)?(\d+(?:\.\d+)?)\s*(кг|гр|г|мл|л|шт)\.?$/u.exec(text);
  if (!match) return null;
  const count = match[1] ? Number(match[1]) : 1;
  const size = Number(match[2]) * count;
  const unit = UNIT_ALIASES[match[3] ?? ""];
  if (!unit || !Number.isFinite(size) || size <= 0) return null;
  return { size: Math.round(size * 1000) / 1000, unit };
}

/**
 * A weighted product is sold in steps of `step` kg at `price` per kg, so one "package" is one step.
 * A packaged product is one unit of `displayRatio` at `price`.
 */
export function toPackage(product: SilpoProduct): { size: number; unit: Unit; price: number } | null {
  if (product.weighted) {
    const step = product.step ?? null;
    if (!step || step <= 0) return null;
    return { size: step, unit: "kg", price: Math.round(product.price * step * 100) / 100 };
  }
  const info = parseDisplayRatio(product.displayRatio);
  return info ? { size: info.size, unit: info.unit, price: product.price } : null;
}

export function toProductMatch(product: SilpoProduct, ingredientId: string, checkedAt: string): ProductMatch | null {
  const pack = toPackage(product);
  if (!pack) return null;
  return {
    ingredientId,
    providerProductId: product.id,
    name: product.name,
    packageSize: pack.size,
    packageUnit: pack.unit,
    price: pack.price,
    // "hasOfferAtBranch: false" means catalog-wide fallback data: not available at this branch.
    inStock: product.available && product.hasOfferAtBranch !== false,
    checkedAt,
  };
}

const numberOf = (value: string | number | null | undefined): number | null => {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value !== "string") return null;
  const parsed = Number(value.trim().replace(",", "."));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};

/** Nutrition per 100 g from Silpo attributes; any missing value makes the whole record unknown (null). */
export function parseNutrition(attributes: SilpoProduct["attributes"]): NutritionInfo | null {
  if (!attributes) return null;
  const energy = attributes["Енергетична цінність (кКал/кДЖ)"];
  const kcal = typeof energy === "string" ? numberOf(energy.split("/")[0]) : numberOf(energy);
  const proteinG = numberOf(attributes["Білки (г)"]);
  const fatG = numberOf(attributes["Жири (г)"]);
  const carbsG = numberOf(attributes["Вуглеводи (г)"]);
  if (kcal === null || proteinG === null || fatG === null || carbsG === null) return null;
  return { kcal, proteinG, fatG, carbsG };
}

export function parseComposition(attributes: SilpoProduct["attributes"]): string | null {
  const value = attributes?.["Склад"];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * A link from a provider response is rendered by the browser, so only https links on the expected Silpo
 * hosts pass; anything else becomes null (no image / no link) rather than an arbitrary URL.
 */
export function safeSilpoUrl(value: string | null | undefined, hosts: readonly string[]): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && hosts.includes(url.hostname) && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
}

const IMAGE_HOSTS = ["images.silpo.ua"] as const;
const SHOP_HOSTS = ["silpo.ua"] as const;

export function toProductDetails(product: SilpoProduct, checkedAt: string): ProductDetails | null {
  const match = toProductMatch(product, "", checkedAt);
  if (!match) return null;
  // Same package rule as the price: per-kg values of weighted goods are converted to one step.
  const perPackage = (value: number) => (product.weighted && product.step ? Math.round(value * product.step * 100) / 100 : value);
  const oldPrice = typeof product.oldPrice === "number" && product.oldPrice > product.price ? perPackage(product.oldPrice) : null;
  const stock =
    typeof product.stock === "number" && Number.isFinite(product.stock) && product.stock >= 0
      ? { amount: product.stock, unit: product.weighted ? ("kg" as const) : ("pcs" as const) }
      : null;
  return {
    ...match,
    nutritionPer100g: parseNutrition(product.attributes),
    composition: parseComposition(product.attributes),
    imageUrl: safeSilpoUrl(product.image, IMAGE_HOSTS),
    productUrl: safeSilpoUrl(product.url, SHOP_HOSTS),
    oldPrice,
    stock,
  };
}

/** Coordinates come as decimal strings ("50.52022000"); anything outside the valid range is dropped. */
function toLocation(branch: z.infer<typeof SilpoBranchSchema>): Branch["location"] {
  const latitude = Number(branch.latitude);
  const longitude = Number(branch.longitude);
  if (branch.latitude == null || branch.longitude == null || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return undefined;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || (latitude === 0 && longitude === 0)) return undefined;
  return { latitude, longitude };
}

export function toBranch(branch: z.infer<typeof SilpoBranchSchema>): Branch {
  const location = toLocation(branch);
  return {
    branchId: branch.branchId,
    displayName: `Сільпо, ${branch.address}`,
    cityOrDistrict: branch.city ?? "",
    deliveryTypes: branch.hasPickup === false ? [] : ["pickup"],
    ...(location ? { location } : {}),
  };
}

/**
 * Silpo search relevance is weak (spike §3.5): "філе куряче" returns smoked and dried fillet first,
 * "помідори" returns salted ones. A processed variant is dropped unless the query itself asks for it.
 */
const PROCESSED_MARKERS = ["копчен", "в'ялен", "вʼялен", "вялен", "сушен", "солон", "маринован", "квашен", "jerky", "чипс", "снек"];

export function isRelevant(query: string, productName: string): boolean {
  const normalize = (value: string) => value.toLocaleLowerCase("uk").replace(/[’ʼ`]/g, "'");
  const q = normalize(query);
  const name = normalize(productName);
  return !PROCESSED_MARKERS.some((marker) => name.includes(marker) && !q.includes(marker));
}
