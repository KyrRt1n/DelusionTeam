import { randomUUID } from "node:crypto";
import { hasDirectConflict } from "../domain/allergens/allergenCheck.js";
import { baseUnitOf, round3 } from "../domain/catalog/packages.js";
import { ConstraintValidator } from "../domain/planning/ConstraintValidator.js";
import { draftMealPlan } from "../domain/planning/MealPlanService.js";
import { MealPlanner } from "../domain/planning/MealPlanner.js";
import { RECIPES } from "../domain/planning/recipes.js";
import type { CodexRecipeProvenance, RecipeTemplate, StoredMealPlan } from "../domain/planning/types.js";
import type { ManualNutritionOverride } from "../domain/profile/types.js";
import { MockCatalogAdapter } from "../infra/catalog/MockCatalogAdapter.js";
import { MOCK_BRANCHES, MOCK_PRODUCTS } from "../infra/catalog/mockCatalogData.js";
import type { CodexGeneration, CodexPilotInput, LlmClient } from "../infra/llm/LlmClient.js";

const branchId = MOCK_BRANCHES[0]!.branchId;
const profile = {
  userId: "codex-pilot",
  goal: "maintain" as const,
  appliances: ["stove", "oven", "microwave", "fridge"] satisfies CodexPilotInput["appliances"],
  maxCookingMinutes: 35,
  budgetPerDay: 650,
  servings: 2,
  allergens: ["gluten", "peanuts"] satisfies CodexPilotInput["allergens"],
  exclusions: [],
};

export const PILOT_NUTRITION_TARGETS: ManualNutritionOverride = { kcal: 1800, proteinG: 90, fatG: 60, carbsG: 225 };

const availableProducts = MOCK_PRODUCTS.filter((product) => product.inStock && !product.unavailableAtBranches?.includes(branchId));
const catalog = availableProducts.flatMap((product) => product.matches.map((canonicalName) => ({
  canonicalName,
  unit: baseUnitOf(product.packageUnit),
})));
const ingredientKey = (ingredient: { canonicalName: string; unit: string }) => `${ingredient.canonicalName}/${ingredient.unit}`;
const vocabulary = new Map(catalog.map((ingredient) => [ingredientKey(ingredient), ingredient]));
const titleKey = (title: string) => title.normalize("NFKC").toLocaleLowerCase("uk").replace(/\s+/gu, " ").trim();
const templateTitles = new Set(RECIPES.map((recipe) => titleKey(recipe.title)));

type CodexPreview = {
  source: "codex";
  plan: StoredMealPlan;
  recipes: readonly RecipeTemplate[];
  provenance: CodexRecipeProvenance;
};

export type PilotPreview = CodexPreview | {
  source: "template";
  reason: "cli_failed" | "draft_rejected" | "plan_ineligible";
  plan: StoredMealPlan;
};

function calculatePlan(planner: MealPlanner) {
  return draftMealPlan(profile, branchId, {
    catalog: new MockCatalogAdapter(), provider: "mock", isDemoData: true,
  }, planner.plan(profile));
}

async function fallback(reason: Extract<PilotPreview, { source: "template" }>["reason"]): Promise<PilotPreview> {
  return { source: "template", reason, plan: await calculatePlan(new MealPlanner()) };
}

function eligiblePlan(plan: StoredMealPlan): boolean {
  const products = new Map(plan.lines.map((line) => [line.ingredientId, line.product]));
  return plan.status === "ready" && plan.dishes.every((dish) => dish.ingredients.every((ingredient) => {
    const product = products.get(ingredient.ingredientId);
    return product ? !hasDirectConflict(plan.allergens, product) : ingredient.optional;
  }));
}

function supportedIngredient(ingredient: RecipeTemplate["ingredients"][number]): boolean {
  const amount = ingredient.amountPerServing * profile.servings;
  return vocabulary.has(ingredientKey(ingredient)) && round3(amount) > 0 &&
    Number.isSafeInteger(Math.round(amount * 1000));
}

export async function previewPilot(client: Pick<LlmClient, "generate">): Promise<PilotPreview> {
  let generation: CodexGeneration;
  try {
    generation = await client.generate({
      appliances: profile.appliances,
      maxCookingMinutes: profile.maxCookingMinutes,
      servings: profile.servings,
      budgetPerDay: profile.budgetPerDay,
      allergens: profile.allergens,
      nutritionTargets: PILOT_NUTRITION_TARGETS,
      catalog: [...vocabulary.values()],
      existingTitles: RECIPES.map((recipe) => recipe.title),
    });
  } catch {
    return fallback("cli_failed");
  }

  const recipes = generation.recipes.map((recipe): RecipeTemplate => ({ ...recipe, id: randomUUID() }));
  const titles = new Set(recipes.map((recipe) => titleKey(recipe.title)));
  const validator = new ConstraintValidator();
  if (titles.size !== 2 || [...titles].some((title) => templateTitles.has(title)) || recipes.some((recipe) => (
    validator.validate(recipe, profile).length > 0 ||
    !recipe.ingredients.some((ingredient) => !ingredient.optional) ||
    !recipe.ingredients.every(supportedIngredient) ||
    new Set(recipe.ingredients.map((ingredient) => ingredient.canonicalName)).size !== recipe.ingredients.length
  ))) {
    return fallback("draft_rejected");
  }

  const plan = await calculatePlan(new MealPlanner(recipes));
  if (!eligiblePlan(plan)) return fallback("plan_ineligible");
  return { source: "codex", plan, recipes, provenance: generation.provenance };
}

export async function confirmPilotRecipes(
  preview: PilotPreview,
  ask: (question: string) => Promise<string | undefined>,
  save: (recipes: readonly RecipeTemplate[], provenance: CodexRecipeProvenance, confirmedAt: Date) => Promise<{ count: number }>,
): Promise<{ count: number } | null> {
  if (preview.source !== "codex" || !eligiblePlan(preview.plan)) return null;
  const answer = (await ask("Оберіть рецепт (1, 2, 1 2) або натисніть Enter для скасування"))?.trim();
  if (answer !== "1" && answer !== "2" && answer !== "1 2") return null;

  const selected = preview.recipes.filter((_, index) => answer.split(" ").includes(String(index + 1)));
  const confirmation = await ask("Для запису вибраних рецептів введіть ТАК");
  if (confirmation?.trim() !== "ТАК") return null;
  return save(selected, preview.provenance, new Date());
}
