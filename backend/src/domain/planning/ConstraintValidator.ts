import { hasDirectConflict } from "../allergens/allergenCheck.js";
import type { Allergen, Appliance } from "../profile/types.js";
import { matchesExclusion, normalizeExclusions } from "./exclusions.js";
import type { RecipeTemplate } from "./types.js";
import { mentionedAppliances } from "./recipeIdentity.js";

export interface RecipeConstraints {
  appliances: readonly Appliance[];
  maxCookingMinutes: number;
  allergens: readonly Allergen[];
  exclusions: readonly string[];
}

export type ConstraintViolation = "appliance" | "time" | "allergen" | "exclusion";

export class ConstraintValidator {
  validate(recipe: RecipeTemplate, constraints: RecipeConstraints): ConstraintViolation[] {
    const violations: ConstraintViolation[] = [];
    if (
      !recipe.requiredAppliances.every((appliance) => constraints.appliances.includes(appliance)) ||
      !mentionedAppliances(recipe.steps).every((appliance) => recipe.requiredAppliances.includes(appliance))
    ) {
      violations.push("appliance");
    }
    if (recipe.minutes > constraints.maxCookingMinutes) violations.push("time");
    if (
      recipe.containsAllergens.some((allergen) => constraints.allergens.includes(allergen)) ||
      recipe.ingredients.some((ingredient) =>
        hasDirectConflict(constraints.allergens, { name: ingredient.canonicalName }),
      )
    ) {
      violations.push("allergen");
    }
    const exclusions = normalizeExclusions(constraints.exclusions);
    if ([recipe.title, ...recipe.ingredients.map((ingredient) => ingredient.canonicalName)].some((name) =>
      matchesExclusion(name, exclusions),
    )) {
      violations.push("exclusion");
    }
    return violations;
  }
}
