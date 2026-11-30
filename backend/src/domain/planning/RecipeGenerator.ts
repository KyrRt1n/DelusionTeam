import type { PromptNutritionTargets } from "../nutrition/NutritionCalculator.js";
import type { Unit } from "../ports/StoreCatalogPort.js";
import type { RecipeIdentity } from "./recipeIdentity.js";
import type { PlannerInput } from "./MealPlanner.js";
import type { CodexRecipeProvenance, RecipeTemplate } from "./types.js";

export interface CatalogIngredient {
  canonicalName: string;
  unit: Unit;
  packages: Array<{ size: number; price: number }>;
}

export interface RepairFeedback {
  reason: "draft_rejected" | "allergen_conflict";
  details: string[];
}

export interface RecipeGenerationInput extends PlannerInput {
  count: number;
  budgetPerDay: number;
  nutritionTargets: PromptNutritionTargets;
  catalog: readonly CatalogIngredient[];
  avoid: readonly RecipeIdentity[];
  selected: ReadonlyArray<{
    title: string;
    identity: RecipeIdentity;
    ingredients: Array<{ canonicalName: string; amount: number; unit: Unit }>;
  }>;
  repairFeedback?: RepairFeedback;
}

export interface CodexGeneration {
  recipes: Array<Omit<RecipeTemplate, "id">>;
  provenance: CodexRecipeProvenance;
}

export class InvalidRecipeDraftError extends Error {
  constructor() {
    super("The Codex CLI returned an invalid recipe draft.");
  }
}

export interface RecipeGenerator {
  readonly modelId: string;
  readonly promptVersion: string;
  generate(input: RecipeGenerationInput, deadline?: number): Promise<CodexGeneration>;
}
