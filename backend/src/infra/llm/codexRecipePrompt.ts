import type { Unit } from "../../domain/ports/StoreCatalogPort.js";
import type { Allergen, Appliance, ManualNutritionOverride } from "../../domain/profile/types.js";

export const RECIPE_PROMPT_VERSION = "cooksi-recipes-v1";

export interface CodexPilotInput {
  appliances: readonly Appliance[];
  maxCookingMinutes: number;
  servings: number;
  budgetPerDay: number;
  allergens: readonly Exclude<Allergen, "other">[];
  nutritionTargets: ManualNutritionOverride;
  catalog: readonly { canonicalName: string; unit: Unit }[];
  existingTitles: readonly string[];
}

export function recipePrompt(input: CodexPilotInput): string {
  const { appliances, maxCookingMinutes, servings, budgetPerDay, allergens, nutritionTargets, catalog, existingTitles } = input;
  return [
    RECIPE_PROMPT_VERSION,
    "Створи рівно дві різні нові страви для локального демо Cooksi. Назви і кроки напиши українською.",
    "Використовуй тільки техніку з appliances. Час кожної страви має вкладатися в maxCookingMinutes.",
    "Уникай алергенів із allergens. У containsAllergens познач підтримувані алергени, які є у страві.",
    "Використовуй лише точні canonicalName та відповідні unit зі словника catalog. Кожен інгредієнт перелічуй один раз.",
    "У amountPerServing записуй кількість на одну порцію. Познач optional=true лише для інгредієнтів, без яких страву можна приготувати.",
    "Залишай перелік інгредієнтів коротким, щоб покупка цілих упаковок для servings вклалася в budgetPerDay (грн).",
    "Враховуй nutritionTargets як орієнтир для денного раціону на людину. Cooksi розрахує ціну та поживність самостійно.",
    "Придумай страви, що відрізняються від existingTitles. Поверни лише JSON за наданою схемою. Не використовуй інструменти.",
    JSON.stringify({ appliances, maxCookingMinutes, servings, budgetPerDay, allergens, nutritionTargets, catalog, existingTitles }),
  ].join("\n");
}
