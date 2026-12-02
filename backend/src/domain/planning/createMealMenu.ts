import { hasDirectConflict } from "../allergens/allergenCheck.js";
import { BasketService } from "../basket/BasketService.js";
import { CatalogMatcher } from "../catalog/CatalogMatcher.js";
import { round3 } from "../catalog/packages.js";
import { RequestCatalogCache } from "../catalog/RequestCatalogCache.js";
import { computeDailyNutritionTarget, toPromptNutritionTargets } from "../nutrition/NutritionCalculator.js";
import type { UserProfile } from "../profile/types.js";
import { ConstraintValidator } from "./ConstraintValidator.js";
import { matchesExclusion, normalizeExclusions } from "./exclusions.js";
import { MAX_DISHES, NoMatchingDishesError, type MealPlanner } from "./MealPlanner.js";
import { suggestRelaxations } from "./conditionAdvice.js";
import { progressReporter, type PlanningProgressListener } from "./planningProgress.js";
import type { CatalogContext } from "./MealPlanService.js";
import { InvalidRecipeDraftError, type CatalogIngredient, type RecipeGenerator, type RepairFeedback } from "./RecipeGenerator.js";
import { normalizeIngredientName, recipeIdentity, type RecipeIdentity } from "./recipeIdentity.js";
import type { GenerationAttempt, MatchedLine, PlannedDish, RecipeSource, RecipeTemplate } from "./types.js";

export interface MealMenuOptions {
  loadRecipes(): Promise<readonly RecipeTemplate[]>;
  history(userId: string): Promise<RecipeIdentity[]>;
  vocabulary(branchId: string): CatalogIngredient[];
  generator: RecipeGenerator;
}

/** Matched ready recipes considered per plan; see the comment where it is applied. */
export const MAX_READY_CANDIDATES = 8;
/** Ready recipes matched against the store per plan at most, matched or not. */
export const MAX_READY_ATTEMPTS = MAX_READY_CANDIDATES * 3;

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

function directAllergenConflicts(dish: PlannedDish, lines: MatchedLine[], profile: UserProfile): string[] {
  const products = new Map(lines.map((line) => [line.ingredientId, line.product]));
  return dish.ingredients
    .filter((ingredient) => {
      const product = products.get(ingredient.ingredientId);
      return Boolean(product && hasDirectConflict(profile.allergens, product));
    })
    .map((ingredient) => ingredient.canonicalName);
}

function eligibleProducts(dish: PlannedDish, lines: MatchedLine[], profile: UserProfile): boolean {
  const products = new Map(lines.map((line) => [line.ingredientId, line.product]));
  return dish.ingredients.every((ingredient) => {
    const product = products.get(ingredient.ingredientId);
    return product ? !hasDirectConflict(profile.allergens, product) : ingredient.optional;
  });
}

/** recentPlans — dish titles of the user's latest plans, newest first: ready recipes rotate least recently used first. */
export async function createMealMenu(
  profile: UserProfile, branchId: string, context: CatalogContext, planner: MealPlanner, options?: MealMenuOptions,
  recentPlans: ReadonlyArray<readonly string[]> = [], onProgress?: PlanningProgressListener,
): Promise<Menu & { generationAttempts?: GenerationAttempt[] }> {
  const progress = progressReporter(onProgress);
  progress.reach("dishes");
  const library = planner.library(await options?.loadRecipes() ?? []);
  const exclusions = normalizeExclusions(profile.exclusions);
  const constraints = { allergens: profile.allergens, exclusions };
  // Pairs share products: one cache for the whole menu search keeps repeated catalog calls off the network.
  const catalogCache = new RequestCatalogCache(context.catalog);
  const matcher = new CatalogMatcher(catalogCache);
  const basket = new BasketService(catalogCache);
  const matches = new Map<RecipeTemplate, MatchedDish | null>();

  async function matchWithConflicts(recipe: RecipeTemplate, source: RecipeSource): Promise<{ matched: MatchedDish | null; allergenConflicts: string[] }> {
    const previous = matches.get(recipe);
    if (previous !== undefined) return { matched: previous, allergenConflicts: [] };
    const dish = { ...planner.toDish(recipe, profile.servings), source };
    progress.reach("products");
    const lines = await matcher.match(branchId, [dish], constraints);
    let allergenConflicts = directAllergenConflicts(dish, lines, profile);
    const result = eligibleProducts(dish, lines, profile) ? { dish, lines } : null;
    if (!result && allergenConflicts.length === 0 && profile.allergens.length > 0) {
      const unconstrained = await matcher.match(branchId, [dish], { allergens: [], exclusions });
      allergenConflicts = directAllergenConflicts(dish, unconstrained, profile);
    }
    matches.set(recipe, result);
    return { matched: result, allergenConflicts };
  }

  async function match(recipe: RecipeTemplate, source: RecipeSource): Promise<MatchedDish | null> {
    return (await matchWithConflicts(recipe, source)).matched;
  }

  async function assemble(parts: MatchedDish[]): Promise<Menu> {
    const dishes = parts.map(({ dish }) => dish);
    const lines = await basket.cheapenOnce(
      branchId, dishes, parts.flatMap((part) => part.lines), profile.budgetPerDay, exclusions, profile.allergens,
    );
    const { summary } = BasketService.buildShoppingList(dishes, lines, profile.budgetPerDay);
    progress.variantChecked();
    return { dishes, lines, totalPrice: summary.totalPrice, isOverBudget: summary.isOverBudget };
  }

  // Every candidate costs catalog searches, product details and replacement lookups (network calls with Silpo),
  // and pairs grow quadratically. Recipes come least recently used first, so a bounded window still reaches every
  // recipe over a few plans. Only recipes the store can supply take a window place (an out-of-stock recipe never
  // enters the history, so it would hold its place forever); MAX_READY_ATTEMPTS bounds the match calls.
  // US-4.4: recipes that pass the conditions but still fail point at the store's products, not the conditions.
  const noMatch = () => new NoMatchingDishesError(suggestRelaxations(library, profile, planner.eligible(profile, library).length));
  const eligible = planner.eligible(profile, library, recentPlans)
    .filter((recipe) => validAmounts(recipe, profile.servings));
  const window: Array<{ recipe: RecipeTemplate; part: MatchedDish }> = [];
  let cursor = 0;
  /** Recipes matched past the window, matched or not, as long as the attempt budget allows. */
  async function nextMatchable(): Promise<{ recipe: RecipeTemplate; part: MatchedDish } | undefined> {
    while (cursor < eligible.length && cursor < MAX_READY_ATTEMPTS) {
      const recipe = eligible[cursor];
      cursor += 1;
      if (!recipe) continue;
      const part = await match(recipe, "template");
      if (part) return { recipe, part };
    }
    return undefined;
  }
  async function windowAt(index: number): Promise<{ recipe: RecipeTemplate; part: MatchedDish } | undefined> {
    while (window.length <= index && window.length < MAX_READY_CANDIDATES) {
      const next = await nextMatchable();
      if (!next) break;
      window.push(next);
    }
    return window[index];
  }
  let ready: MatchedDish | null = null;
  let readyMenu: Menu | null = null;
  let sameSlotMenu: Menu | null = null;
  let overBudgetPair: Menu | null = null;
  let overBudgetSingle: Menu | null = null;
  for (let index = 0; ; index += 1) {
    const current = await windowAt(index);
    if (!current) break;
    const { recipe, part: first } = current;
    if (!readyMenu) {
      const single = await assemble([first]);
      if (!single.isOverBudget) {
        readyMenu = single;
        ready = first;
      } else {
        overBudgetSingle = cheaper(overBudgetSingle, single);
      }
    }
    for (let partnerIndex = index + 1; ; partnerIndex += 1) {
      const next = await windowAt(partnerIndex);
      if (!next) break;
      const { recipe: partner, part: second } = next;
      const sameSlot = recipe.mealSlot === partner.mealSlot;
      if (sameSlot && sameSlotMenu) continue;
      if (JSON.stringify(recipeIdentity(recipe, recipe.steps)) === JSON.stringify(recipeIdentity(partner, partner.steps))) continue;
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
  // No in-budget dish in the window: a single ready dish past it still beats an over-budget menu.
  while (!readyMenu) {
    const next = await nextMatchable();
    if (!next) break;
    const single = await assemble([next.part]);
    if (single.isOverBudget) {
      overBudgetSingle = cheaper(overBudgetSingle, single);
    } else {
      readyMenu = single;
      ready = next.part;
    }
  }
  const overBudgetReady = overBudgetPair ?? overBudgetSingle;
  if (!options) {
    if (readyMenu) return readyMenu;
    if (overBudgetReady) return overBudgetReady;
    throw noMatch();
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
  let inBudgetCodex: Menu | null = null;
  let repairUsed = false;
  let pendingRepair: RepairFeedback | undefined;

  for (let attempt = 0; attempt < 2 && performance.now() < deadline; attempt += 1) {
    const count = MAX_DISHES - selected.length;
    const started = performance.now();
    const run: GenerationAttempt = {
      outcome: "cli_failed", latencyMs: 0, modelId: generator.modelId, promptVersion: generator.promptVersion,
    };
    generationAttempts.push(run);
    const repairFeedback = pendingRepair;
    pendingRepair = undefined;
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
        ...(repairFeedback ? { repairFeedback } : {}),
      }, deadline);
      recipes = draft.recipes.map((recipe, index) => ({
        ...recipe,
        id: `draft-${attempt}-${index}`,
        ingredients: recipe.ingredients.map((ingredient) => ({
          ...ingredient, canonicalName: names.get(ingredientKey(ingredient)) ?? ingredient.canonicalName,
        })),
      }));
    } catch (error) {
      if (error instanceof InvalidRecipeDraftError) {
        run.outcome = "draft_rejected";
        if (!repairUsed) {
          repairUsed = true;
          pendingRepair = {
            reason: "draft_rejected",
            details: ["Попередня чернетка не відповідала JSON-схемі або кількості страв."],
          };
          continue;
        }
      }
      break;
    } finally {
      run.latencyMs = Math.round(performance.now() - started);
    }

    const drafts = recipes.map((recipe) => ({ recipe, identity: recipeIdentity(recipe, recipe.steps) }));
    const draftIssues = new Set<string>();
    if (drafts.length !== count) draftIssues.add("wrong_recipe_count");
    for (const { recipe, identity } of drafts) {
      for (const violation of validator.validate(recipe, profile)) draftIssues.add(`constraint:${violation}`);
      if (recipe.steps.some((step) => matchesExclusion(step, exclusions))) draftIssues.add("exclusion_in_steps");
      if (!validAmounts(recipe, profile.servings)) draftIssues.add("invalid_amounts");
      if (identity.ingredients.length !== recipe.ingredients.length) draftIssues.add("duplicate_ingredients");
      if (!recipe.ingredients.every((ingredient) => names.has(ingredientKey(ingredient)))) draftIssues.add("unknown_catalog_ingredient");
    }
    if (draftIssues.size > 0) {
      run.outcome = "draft_rejected";
      if (!repairUsed) {
        repairUsed = true;
        pendingRepair = { reason: "draft_rejected", details: [...draftIssues] };
        continue;
      }
      break;
    }

    let invalidProducts = false;
    const batchConflicts = new Set<string>();
    const batchKeys = new Set<string>();
    const batchMatched: Array<{ key: string; identity: RecipeIdentity; part: MatchedDish }> = [];
    for (const { recipe, identity } of drafts) {
      const key = JSON.stringify(identity);
      if (avoid.has(key) || batchKeys.has(key)) continue;
      batchKeys.add(key);
      const { matched, allergenConflicts } = await matchWithConflicts(recipe, "codex");
      if (!matched) {
        invalidProducts = true;
        for (const name of allergenConflicts) batchConflicts.add(name);
        break;
      }
      batchMatched.push({ key, identity, part: matched });
    }
    if (invalidProducts) {
      run.outcome = "plan_ineligible";
      if (batchConflicts.size > 0 && !repairUsed) {
        repairUsed = true;
        pendingRepair = { reason: "allergen_conflict", details: [...batchConflicts] };
        continue;
      }
      break;
    }
    for (const { key, identity, part } of batchMatched) {
      avoid.set(key, identity);
      selected.push(part);
    }
    const menu = await assemble(selected);
    if (menu.isOverBudget) {
      // An in-budget menu (ready, or one kept Codex dish) beats any over-budget one.
      if (readyMenu || inBudgetCodex) {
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
    // One new dish (the other draft was a duplicate) that fits the budget: kept in case the retry fails.
    inBudgetCodex = menu;
    run.outcome = "duplicates";
  }

  if (readyMenu) return { ...readyMenu, generationAttempts };
  if (inBudgetCodex) return { ...inBudgetCodex, generationAttempts };
  const overBudgetFallback = bestOverBudget(overBudgetReady, overBudgetCodex);
  if (overBudgetFallback) return { ...overBudgetFallback, generationAttempts };
  throw noMatch();
}
