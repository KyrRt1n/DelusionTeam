import { hasDirectConflict } from "../allergens/allergenCheck.js";
import { BasketService } from "../basket/BasketService.js";
import { CatalogMatcher } from "../catalog/CatalogMatcher.js";
import { round3 } from "../catalog/packages.js";
import { computeDailyNutritionTarget, toPromptNutritionTargets } from "../nutrition/NutritionCalculator.js";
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
type Menu = { dishes: PlannedDish[]; lines: MatchedLine[]; totalPrice: number; isOverBudget: boolean };

function cheaper(current: Menu | null, candidate: Menu): Menu {
  return !current || candidate.totalPrice < current.totalPrice ? candidate : current;
}

function bestOverBudget(readyOption: Menu | null, codexOption: Menu | null): Menu | null {
  if (!readyOption) return codexOption;
  if (!codexOption) return readyOption;
  if (codexOption.dishes.length !== readyOption.dishes.length) {
    return codexOption.dishes.length > readyOption.dishes.length ? codexOption : readyOption;
  }
  return codexOption.totalPrice < readyOption.totalPrice ? codexOption : readyOption;
}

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

  async function assemble(parts: MatchedDish[]): Promise<Menu> {
    const dishes = parts.map(({ dish }) => dish);
    const lines = await basket.cheapenOnce(
      branchId, dishes, parts.flatMap((part) => part.lines), profile.budgetPerDay, exclusions, profile.allergens,
    );
    const { summary } = BasketService.buildShoppingList(dishes, lines, profile.budgetPerDay);
    return { dishes, lines, totalPrice: summary.totalPrice, isOverBudget: summary.isOverBudget };
  }

  const eligible = planner.eligible(profile, library).filter((recipe) => validAmounts(recipe, profile.servings));
  let ready: MatchedDish | null = null;
  let readyMenu: Menu | null = null;
  let sameSlotMenu: Menu | null = null;
  let overBudgetPair: Menu | null = null;
  let overBudgetSingle: Menu | null = null;
  for (const [index, recipe] of eligible.entries()) {
    const first = await match(recipe, "template");
    if (!first) continue;
    if (!readyMenu) {
      const single = await assemble([first]);
      if (!single.isOverBudget) {
        readyMenu = single;
        ready = first;
      } else {
        overBudgetSingle = cheaper(overBudgetSingle, single);
      }
    }
    for (const partner of eligible.slice(index + 1)) {
      const sameSlot = recipe.mealSlot === partner.mealSlot;
      if (sameSlot && sameSlotMenu) continue;
      if (JSON.stringify(recipeIdentity(recipe, recipe.steps)) === JSON.stringify(recipeIdentity(partner, partner.steps))) continue;
      const second = await match(partner, "template");
      if (!second) continue;
      const pair = await assemble([first, second]);
      if (!pair.isOverBudget) {
        if (!sameSlot) return pair;
        sameSlotMenu = pair;
      } else {
        overBudgetPair = cheaper(overBudgetPair, pair);
      }
    }
  }
  if (sameSlotMenu) return sameSlotMenu;
  const overBudgetReady = overBudgetPair ?? overBudgetSingle;
  if (context.provider === "silpo" || !options) {
    if (readyMenu) return readyMenu;
    if (overBudgetReady) return overBudgetReady;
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
  const nutritionTargets = toPromptNutritionTargets(computeDailyNutritionTarget(profile));
  const deadline = performance.now() + 60_000;
  let overBudgetCodex: Menu | null = null;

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
        exclusions, nutritionTargets,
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
    if (invalidProducts) {
      run.outcome = "plan_ineligible";
      break;
    }
    const menu = await assemble(selected);
    if (menu.isOverBudget) {
      if (readyMenu) {
        run.outcome = "plan_ineligible";
        break;
      }
      if (selected.length === MAX_DISHES) {
        if (!overBudgetReady || menu.totalPrice <= overBudgetReady.totalPrice) {
          run.outcome = "accepted";
          return { ...menu, generationAttempts };
        }
        run.outcome = "plan_ineligible";
        break;
      }
      overBudgetCodex = cheaper(overBudgetCodex, menu);
      run.outcome = "duplicates";
      continue;
    }
    if (selected.length === MAX_DISHES) {
      run.outcome = "accepted";
      return { ...menu, generationAttempts };
    }
    run.outcome = "duplicates";
  }

  if (readyMenu) return { ...readyMenu, generationAttempts };
  const overBudgetFallback = bestOverBudget(overBudgetReady, overBudgetCodex);
  if (overBudgetFallback) return { ...overBudgetFallback, generationAttempts };
  throw new NoMatchingDishesError();
}
