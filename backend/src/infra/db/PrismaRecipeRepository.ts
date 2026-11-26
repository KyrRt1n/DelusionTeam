import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { RECIPES } from "../../domain/planning/recipes.js";
import type { CodexRecipeProvenance, RecipeTemplate } from "../../domain/planning/types.js";

function copyTemplate(recipe: RecipeTemplate) {
  return {
    id: recipe.id,
    title: recipe.title,
    mealSlot: recipe.mealSlot,
    requiredAppliances: recipe.requiredAppliances,
    minutes: recipe.minutes,
    ingredients: recipe.ingredients.map(({ canonicalName, amountPerServing, unit, optional }) => ({
      canonicalName,
      amountPerServing,
      unit,
      ...(optional === undefined ? {} : { optional }),
    })),
    steps: recipe.steps,
    containsAllergens: recipe.containsAllergens,
  } satisfies Prisma.InputJsonObject;
}

function normalizeText(value: string): string {
  return value.normalize("NFC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("uk");
}

function fingerprint(recipe: RecipeTemplate, provenance: CodexRecipeProvenance): string {
  // Preserve step order and exact amounts. Ingredient and tag lists are unordered for identity.
  const ingredients = recipe.ingredients.map(({ canonicalName, amountPerServing, unit, optional }) =>
    JSON.stringify([normalizeText(canonicalName), amountPerServing, unit, optional ?? false]),
  ).sort();
  const identity = [
    normalizeText(recipe.title),
    recipe.mealSlot,
    [...new Set(recipe.requiredAppliances)].sort(),
    recipe.minutes,
    ingredients,
    recipe.steps.map(normalizeText),
    [...new Set(recipe.containsAllergens)].sort(),
    provenance.cliVersion,
    provenance.modelId,
    provenance.promptVersion,
  ];
  return createHash("sha256").update(JSON.stringify(identity)).digest("hex");
}

export class PrismaRecipeRepository {
  constructor(private readonly client: Pick<PrismaClient, "recipe" | "$transaction">) {}

  importManual() {
    return this.client.recipe.createMany({
      data: RECIPES.map((recipe) => ({
        id: recipe.id,
        template: copyTemplate(recipe),
        source: "manual",
        addedBy: "mykhailopulov",
        sourceCommit: "eb08180d91f616697729aec9dc80abb8b20c24bf",
      })),
      skipDuplicates: true,
    });
  }

  saveCodex(recipes: readonly RecipeTemplate[], provenance: CodexRecipeProvenance, confirmedAt: Date) {
    const data = recipes.map((recipe) => ({
      id: recipe.id,
      template: copyTemplate(recipe),
      source: "codex" as const,
      cliVersion: provenance.cliVersion,
      modelId: provenance.modelId,
      promptVersion: provenance.promptVersion,
      confirmedAt,
      fingerprint: fingerprint(recipe, provenance),
    }));
    return this.client.$transaction(async (tx) => {
      const inserted = await tx.recipe.createMany({ data, skipDuplicates: true });
      const fingerprints = [...new Set(data.map((recipe) => recipe.fingerprint))];
      const saved = await tx.recipe.count({ where: { fingerprint: { in: fingerprints } } });
      // The unique constraint also covers ids. Roll back if an id collision suppressed a new recipe.
      if (saved !== fingerprints.length) {
        throw new Error("A recipe ID is already in use for different content.");
      }
      return inserted;
    });
  }
}
