import { hasDirectConflict } from "../allergens/allergenCheck.js";
import { BasketService } from "../basket/BasketService.js";
import { CatalogMatcher } from "../catalog/CatalogMatcher.js";
import { round3 } from "../catalog/packages.js";
import type { UserProfile } from "../profile/types.js";
import { ConstraintValidator } from "./ConstraintValidator.js";
import { matchesExclusion, normalizeExclusions } from "./exclusions.js";
import { MAX_DISHES, NoMatchingDishesError, type MealPlanner } from "./MealPlanner.js";
import type { CatalogContext } from "./MealPlanService.js";
import { InvalidRecipeDraftError, type CatalogIngredient, type RecipeGenerator } from "./RecipeGenerator.js";
import { normalizeIngredientName, recipeIdentity, type RecipeIdentity } from "./recipeIdentity.js";
import type { GenerationAttempt, MatchedLine, PlannedDish, RecipeSource, RecipeTemplate } from "./types.js";

export interface MealMenuOptions {
  loadRecipes(): Promise<readonly RecipeTemplate[]>;
  history(userId: string): Promise<RecipeIdentity[]>;
  vocabulary(branchId: string): CatalogIngredient[];
  generator: RecipeGenerator;
}

type MatchedDish = { dish: PlannedDish; lines: MatchedLine[] };
type Menu = { dishes: PlannedDish[]; lines: MatchedLine[]; totalPrice: number };

// Ingredient.amount is Decimal(12, 3) and the planner rounds to three decimals.
function validAmounts(recipe: RecipeTemplate, servings: number): boolean {
  return recipe.ingredients.some((ingredient) => !ingredient.optional) && recipe.ingredients.every(({ amountPerServing }) => {
    const amount = round3(amountPerServing * servings);
    return amount > 0 && amount < 1_000_000_000;
  });
}

function eligibleProducts(dish: PlannedDish, lines: MatchedLine[], profile: UserProfile): boolean {
  const products = new Map(lines.map((line) => [line.ingredientId, line.product]));
  return dish.ingredients.every((ingredient) => {
    const product = products.get(ingredient.ingredientId);
    return product ? !hasDirectConflict(profile.allergens, product) : ingredient.optional;
  });
}

export async function createMealMenu(
  profile: UserProfile, branchId: string, context: CatalogContext, planner: MealPlanner, options?: MealMenuOptions,
): Promise<Menu & { generationAttempts?: GenerationAttempt[] }> {
  const library = planner.library(await options?.loadRecipes() ?? []);
  const exclusions = normalizeExclusions(profile.exclusions);
  const constraints = { allergens: profile.allergens, exclusions };
  const matcher = new CatalogMatcher(context.catalog);
  const basket = new BasketService(context.catalog);
  const matches = new Map<RecipeTemplate, MatchedDish | null>();

  async function match(recipe: RecipeTemplate, source: RecipeSource): Promise<MatchedDish | null> {
    const previous = matches.get(recipe);
    if (previous !== undefined) return previous;
    const dish = { ...planner.toDish(recipe, profile.servings), source };
    const lines = await matcher.match(branchId, [dish], constraints);
    const result = eligibleProducts(dish, lines, profile) ? { dish, lines } : null;
    matches.set(recipe, result);
    return result;
  }

  async function assemble(parts: MatchedDish[]): Promise<Menu | null> {
    const dishes = parts.map(({ dish }) => dish);
    const lines = await basket.cheapenOnce(
      branchId, dishes, parts.flatMap((part) => part.lines), profile.budgetPerDay, exclusions, profile.allergens,
    );
    const { summary } = BasketService.buildShoppingList(dishes, lines, profile.budgetPerDay);
    return summary.isOverBudget ? null : { dishes, lines, totalPrice: summary.totalPrice };
  }

  const eligible = planner.eligible(profile, library).filter((recipe) => validAmounts(recipe, profile.servings));
  let ready: MatchedDish | null = null;
  let readyMenu: Menu | null = null;
  let sameSlotMenu: Menu | null = null;
  for (const [index, recipe] of eligible.entries()) {
    const first = await match(recipe, "template");
    if (!first) continue;
    if (!readyMenu) {
      readyMenu = await assemble([first]);
      if (readyMenu) ready = first;
    }
    for (const partner of eligible.slice(index + 1)) {
      const sameSlot = recipe.mealSlot === partner.mealSlot;
      if (sameSlot && sameSlotMenu) continue;
      if (JSON.stringify(recipeIdentity(recipe, recipe.steps)) === JSON.stringify(recipeIdentity(partner, partner.steps))) continue;
      const second = await match(partner, "template");
      if (!second) continue;
      const pair = await assemble([first, second]);
      if (pair && !sameSlot) return pair;
      if (pair) sameSlotMenu = pair;
    }
  }
  if (sameSlotMenu) return sameSlotMenu;
  if (context.provider === "silpo" || !options) {
    if (readyMenu) return readyMenu;
    throw new NoMatchingDishesError();
  }

  const avoid = new Map<string, RecipeIdentity>();
  for (const identity of [
    ...library.map((recipe) => recipeIdentity(recipe, recipe.steps)),
    ...await options.history(profile.userId),
  ]) avoid.set(JSON.stringify(identity), identity);

  const catalog = options.vocabulary(branchId);
  const ingredientKey = ({ canonicalName, unit }: { canonicalName: string; unit: string }) =>
    JSON.stringify([normalizeIngredientName(canonicalName), unit]);
  const names = new Map(catalog.map((ingredient) => [ingredientKey(ingredient), ingredient.canonicalName]));
  const validator = new ConstraintValidator();
  const selected = ready ? [ready] : [];
  const generationAttempts: GenerationAttempt[] = [];
  const { generator } = options;
  const deadline = performance.now() + 60_000;

  for (let attempt = 0; attempt < 2 && performance.now() < deadline; attempt += 1) {
    const count = MAX_DISHES - selected.length;
    const started = performance.now();
    const run: GenerationAttempt = {
      outcome: "cli_failed", latencyMs: 0, modelId: generator.modelId, promptVersion: generator.promptVersion,
    };
    generationAttempts.push(run);
    let recipes: RecipeTemplate[];
    try {
      const draft = await generator.generate({
        count, catalog, avoid: [...avoid.values()],
        selected: selected.map(({ dish }) => ({
          title: dish.title, identity: recipeIdentity(dish, dish.steps.map(({ instruction }) => instruction)),
          ingredients: dish.ingredients.map(({ canonicalName, amount, unit }) => ({ canonicalName, amount, unit })),
        })),
        appliances: profile.appliances, maxCookingMinutes: profile.maxCookingMinutes,
        servings: profile.servings, budgetPerDay: profile.budgetPerDay, allergens: profile.allergens,
        exclusions, nutritionTargets: profile.manualOverride,
      }, deadline);
      recipes = draft.recipes.map((recipe, index) => ({
        ...recipe,
        id: `draft-${attempt}-${index}`,
        ingredients: recipe.ingredients.map((ingredient) => ({
          ...ingredient, canonicalName: names.get(ingredientKey(ingredient)) ?? ingredient.canonicalName,
        })),
      }));
    } catch (error) {
      if (error instanceof InvalidRecipeDraftError) run.outcome = "draft_rejected";
      break;
    } finally {
      run.latencyMs = Math.round(performance.now() - started);
    }

    const drafts = recipes.map((recipe) => ({ recipe, identity: recipeIdentity(recipe, recipe.steps) }));
    if (drafts.length !== count || drafts.some(({ recipe, identity }) =>
      validator.validate(recipe, profile).length > 0 ||
      recipe.steps.some((step) => matchesExclusion(step, exclusions)) ||
      !validAmounts(recipe, profile.servings) ||
      identity.ingredients.length !== recipe.ingredients.length ||
      !recipe.ingredients.every((ingredient) => names.has(ingredientKey(ingredient))),
    )) {
      run.outcome = "draft_rejected";
      break;
    }

    let invalidProducts = false;
    for (const { recipe, identity } of drafts) {
      const key = JSON.stringify(identity);
      if (avoid.has(key)) continue;
      const part = await match(recipe, "codex");
      if (!part) {
        invalidProducts = true;
        break;
      }
      avoid.set(key, identity);
      selected.push(part);
    }
    const menu = invalidProducts ? null : await assemble(selected);
    if (!menu) {
      run.outcome = "plan_ineligible";
      break;
    }
    if (selected.length === MAX_DISHES) {
      run.outcome = "accepted";
      return { ...menu, generationAttempts };
    }
    run.outcome = "duplicates";
  }

  if (readyMenu) return { ...readyMenu, generationAttempts };
  throw new NoMatchingDishesError();
}
