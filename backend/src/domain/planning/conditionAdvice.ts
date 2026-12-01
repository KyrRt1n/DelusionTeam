// Advice for an empty result (US-4.4): which single change of the saved conditions would let Cooksi plan.
// Deterministic: every suggestion is checked against the recipe library with the same ConstraintValidator the
// planner uses. Allergens are never suggested for relaxing: that is a safety boundary, not a preference.

import type { Allergen, Appliance } from "../profile/types.js";
import { ConstraintValidator, type RecipeConstraints } from "./ConstraintValidator.js";
import type { RecipeTemplate } from "./types.js";

export type ConditionSuggestion =
  | { kind: "increase_time"; maxCookingMinutes: number; recipeCount: number }
  | { kind: "add_appliances"; appliances: Appliance[]; recipeCount: number }
  | { kind: "remove_exclusion"; exclusion: string; recipeCount: number }
  | { kind: "change_store"; recipeCount: number };

export const MAX_SUGGESTIONS = 3;

export interface AdviceInput extends RecipeConstraints {
  appliances: readonly Appliance[];
  allergens: readonly Allergen[];
}

/**
 * `recipesFitConditions` is how many recipes already pass the conditions: when it is positive, the plan failed
 * because the store had no suitable products, so the only advice is another store.
 */
export function suggestRelaxations(
  recipes: readonly RecipeTemplate[],
  input: AdviceInput,
  recipesFitConditions = 0,
): ConditionSuggestion[] {
  if (recipesFitConditions > 0) return [{ kind: "change_store", recipeCount: recipesFitConditions }];

  const validator = new ConstraintValidator();
  const fits = (constraints: RecipeConstraints) => recipes.filter((recipe) => validator.validate(recipe, constraints).length === 0).length;
  const suggestions: ConditionSuggestion[] = [];

  // Time: the smallest limit that admits at least one more recipe, everything else unchanged.
  const slower = [...new Set(recipes.map((recipe) => recipe.minutes))]
    .filter((minutes) => minutes > input.maxCookingMinutes)
    .sort((left, right) => left - right);
  for (const minutes of slower) {
    const count = fits({ ...input, maxCookingMinutes: minutes });
    if (count > 0) {
      suggestions.push({ kind: "increase_time", maxCookingMinutes: minutes, recipeCount: count });
      break;
    }
  }

  // Appliances: the smallest set of missing appliances, then the one that unlocks the most recipes.
  const missingSets = new Map<string, Appliance[]>();
  for (const recipe of recipes) {
    const missing = recipe.requiredAppliances.filter((appliance) => !input.appliances.includes(appliance));
    if (missing.length > 0) missingSets.set([...missing].sort().join("+"), [...missing].sort());
  }
  const applianceOptions = [...missingSets.values()]
    .map((missing) => ({ missing, count: fits({ ...input, appliances: [...input.appliances, ...missing] }) }))
    .filter((option) => option.count > 0)
    .sort((left, right) => left.missing.length - right.missing.length || right.count - left.count);
  const bestAppliances = applianceOptions[0];
  if (bestAppliances) suggestions.push({ kind: "add_appliances", appliances: bestAppliances.missing, recipeCount: bestAppliances.count });

  // Exclusions: dropping one exclusion; the one that unlocks the most recipes.
  const exclusionOptions = input.exclusions
    .map((exclusion, index) => ({
      exclusion,
      count: fits({ ...input, exclusions: input.exclusions.filter((_, other) => other !== index) }),
    }))
    .filter((option) => option.count > 0)
    .sort((left, right) => right.count - left.count);
  const bestExclusion = exclusionOptions[0];
  if (bestExclusion) suggestions.push({ kind: "remove_exclusion", exclusion: bestExclusion.exclusion, recipeCount: bestExclusion.count });

  return suggestions.sort((left, right) => right.recipeCount - left.recipeCount).slice(0, MAX_SUGGESTIONS);
}
