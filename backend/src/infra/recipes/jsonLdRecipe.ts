// Offline recipe import (ADR 0010): reads the schema.org `Recipe` JSON-LD that recipe sites such as
// klopotenko.com embed, and turns it into a DRAFT for a human to curate into domain/planning/recipes.ts.
// Nothing here runs while planning: the planner only ever sees the committed, reviewed templates.
// Page content is data, never instructions; every field is validated with Zod before use.

import { z } from "zod";
import { checkAllergen } from "../../domain/allergens/allergenCheck.js";
import type { Unit } from "../../domain/ports/StoreCatalogPort.js";
import { ALLERGEN_VALUES, type Allergen, type Appliance } from "../../domain/profile/types.js";

/** Recipe sites we import from and link to; a recipe `source` must point at one of them. */
export const TRUSTED_RECIPE_HOSTS: readonly string[] = ["klopotenko.com"];

const TextSchema = z.string().trim().min(1);

const InstructionSchema: z.ZodType<string[], z.ZodTypeDef, unknown> = z.lazy(() =>
  z.union([
    TextSchema.transform((text) => [text]),
    z.object({ text: TextSchema }).passthrough().transform((step) => [step.text]),
    z.object({ itemListElement: z.array(InstructionSchema) }).passthrough().transform((section) => section.itemListElement.flat()),
  ]),
);

const RecipeJsonLdSchema = z
  .object({
    name: TextSchema,
    url: z.string().url().optional(),
    recipeYield: z.union([z.string(), z.number(), z.array(z.union([z.string(), z.number()]))]).optional(),
    totalTime: z.string().optional(),
    cookTime: z.string().optional(),
    prepTime: z.string().optional(),
    recipeIngredient: z.array(TextSchema).min(1),
    recipeInstructions: z.array(InstructionSchema).optional().default([]),
  })
  .passthrough();

export interface ParsedIngredient {
  raw: string;
  name: string;
  /** null for "до смаку" and lines without a quantity */
  amount: number | null;
  unit: Unit | null;
  optional: boolean;
  /** true when the amount was converted from spoons/cups or a range was collapsed — check it by hand */
  approximate: boolean;
}

export interface RecipeDraft {
  sourceUrl: string;
  title: string;
  servings: number | null;
  minutes: number | null;
  ingredients: ParsedIngredient[];
  /** the site's own step texts — reference for writing our own steps, never committed as-is */
  referenceSteps: string[];
  applianceHints: Appliance[];
  allergenHints: Allergen[];
}

const isRecipeType = (type: unknown): boolean =>
  type === "Recipe" || (Array.isArray(type) && type.includes("Recipe"));

function* jsonLdNodes(value: unknown): Generator<Record<string, unknown>> {
  if (Array.isArray(value)) {
    for (const item of value) yield* jsonLdNodes(item);
  } else if (value !== null && typeof value === "object") {
    const node = value as Record<string, unknown>;
    yield node;
    if (node["@graph"] !== undefined) yield* jsonLdNodes(node["@graph"]);
  }
}

/** Finds the first schema.org Recipe in the page's JSON-LD blocks; null when the page has none. */
export function extractRecipeJsonLd(html: string): z.infer<typeof RecipeJsonLdSchema> | null {
  const blocks = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const [, body] of blocks) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(body ?? "");
    } catch {
      continue;
    }
    for (const node of jsonLdNodes(parsed)) {
      if (!isRecipeType(node["@type"])) continue;
      const recipe = RecipeJsonLdSchema.safeParse(node);
      if (recipe.success) return recipe.data;
    }
  }
  return null;
}

/** ISO-8601 duration (PT1H10M) to whole minutes; null when absent or unparsable. */
export function parseIsoDurationMinutes(value: string | undefined): number | null {
  const match = value?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?$/);
  if (!match || match.slice(1).every((part) => part === undefined)) return null;
  const [days, hours, minutes] = match.slice(1).map((part) => Number(part ?? 0));
  return (days ?? 0) * 1440 + (hours ?? 0) * 60 + (minutes ?? 0);
}

const FRACTIONS: Record<string, string> = { "½": ".5", "¼": ".25", "¾": ".75", "⅓": ".333", "⅔": ".667" };

/** Unit words, longest first. Spoons and cups become millilitres and are marked approximate. */
const UNIT_PATTERNS: Array<{ pattern: RegExp; unit: Unit; factor: number; approximate: boolean }> = [
  { pattern: /^(?:ст\.?\s*л\.?|столов\S*\s+ложк\S*)/i, unit: "ml", factor: 15, approximate: true },
  { pattern: /^(?:ч\.?\s*л\.?|чайн\S*\s+ложк\S*)/i, unit: "ml", factor: 5, approximate: true },
  { pattern: /^склян\S*/i, unit: "ml", factor: 250, approximate: true },
  { pattern: /^кг\.?(?=\s|$)/i, unit: "kg", factor: 1, approximate: false },
  { pattern: /^(?:г|гр)\.?(?=\s|$)/i, unit: "g", factor: 1, approximate: false },
  { pattern: /^мл\.?(?=\s|$)/i, unit: "ml", factor: 1, approximate: false },
  { pattern: /^л\.?(?=\s|$)/i, unit: "l", factor: 1, approximate: false },
  { pattern: /^(?:шт\.?|штук\S*|зуб\.|зубч\S*|гілоч\S*|пуч\S*|головк\S*|ціл\S*)(?=\s|$)/i, unit: "pcs", factor: 1, approximate: false },
];

const QUANTITY = /^(\d+(?:\.\d+)?)(?:\s*[-–—]\s*(\d+(?:\.\d+)?))?\s*/;
const OPTIONAL_MARK = /\(?\s*за\s+бажанням\s*\)?/i;
const TO_TASTE = /\s*(?:—|-)?\s*до\s+смаку.*$/i;

/** Parses one free-text ingredient line ("1,5 кг цілої курки", "½ ч. л. перцю", "сіль до смаку"). */
export function parseIngredientLine(raw: string): ParsedIngredient {
  const optional = OPTIONAL_MARK.test(raw);
  let rest = raw.replace(OPTIONAL_MARK, " ").trim();
  for (const [glyph, decimal] of Object.entries(FRACTIONS)) rest = rest.replace(new RegExp(`(\\d*)${glyph}`, "g"), (_, whole: string) => `${whole || "0"}${decimal}`);
  rest = rest.replace(/(\d),(\d)/g, "$1.$2");

  let amount: number | null = null;
  let unit: Unit | null = null;
  let approximate = false;

  const quantity = rest.match(QUANTITY);
  if (quantity) {
    amount = Number(quantity[2] ?? quantity[1]);
    approximate = quantity[2] !== undefined;
    rest = rest.slice(quantity[0].length);
    const unitMatch = UNIT_PATTERNS.find(({ pattern }) => pattern.test(rest));
    if (unitMatch) {
      amount = Math.round(amount * unitMatch.factor * 1000) / 1000;
      unit = unitMatch.unit;
      approximate ||= unitMatch.approximate;
      rest = rest.replace(unitMatch.pattern, "");
    } else {
      unit = "pcs";
    }
  }

  const name = rest.replace(TO_TASTE, "").replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  return { raw, name, amount, unit, optional, approximate };
}

const APPLIANCE_HINTS: Array<{ appliance: Appliance; stems: string[] }> = [
  { appliance: "oven", stems: ["духовк", "духовц", "запік", "випік"] },
  { appliance: "air_fryer", stems: ["аерогрил", "аерофрит"] },
  { appliance: "microwave", stems: ["мікрохвил"] },
  { appliance: "slow_cooker", stems: ["мультивар"] },
  { appliance: "blender", stems: ["блендер"] },
  { appliance: "stove", stems: ["пательн", "каструл", "сотейник", "ковш", "вогн", "обсмаж", "відвар", "зваріть", "варіть", "кип'ят", "кип’ят"] },
];

const sumOrNull = (...parts: Array<number | null>): number | null =>
  parts.every((part) => part === null) ? null : parts.reduce<number>((sum, part) => sum + (part ?? 0), 0);

/** Keyword hints only: a human confirms appliances and allergens before the recipe is committed. */
export function buildRecipeDraft(html: string, sourceUrl: string): RecipeDraft | null {
  const recipe = extractRecipeJsonLd(html);
  if (!recipe) return null;
  const ingredients = recipe.recipeIngredient.map(parseIngredientLine);
  const referenceSteps = recipe.recipeInstructions.flat();
  const stepText = referenceSteps.join(" ").toLowerCase();
  const yieldValue = Array.isArray(recipe.recipeYield) ? recipe.recipeYield[0] : recipe.recipeYield;
  const servings = Number.parseInt(String(yieldValue ?? ""), 10);

  return {
    sourceUrl,
    title: recipe.name,
    servings: Number.isFinite(servings) && servings > 0 ? servings : null,
    minutes: parseIsoDurationMinutes(recipe.totalTime) ?? sumOrNull(parseIsoDurationMinutes(recipe.cookTime), parseIsoDurationMinutes(recipe.prepTime)),
    ingredients,
    referenceSteps,
    applianceHints: APPLIANCE_HINTS.filter(({ stems }) => stems.some((stem) => stepText.includes(stem))).map(({ appliance }) => appliance),
    allergenHints: ALLERGEN_VALUES.filter(
      (allergen) => allergen !== "other" && ingredients.some((ingredient) => checkAllergen(allergen, { name: ingredient.raw }) === "contains"),
    ),
  };
}
