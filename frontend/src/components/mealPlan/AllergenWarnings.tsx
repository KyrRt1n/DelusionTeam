import type { MealPlanResult } from "../../features/mealPlan/mealPlanClient.js";
import { describeAllergenReason, formatAllergen } from "../../features/mealPlan/planFormat.js";

export function allergenWarningsFor(plan: MealPlanResult, dishId?: string) {
  const names = new Map(plan.dishes.flatMap((dish) => dish.ingredients.map((item) => [`${dish.dishId}:${item.ingredientId}`, item.canonicalName] as const)));
  return plan.matchedIngredients
    .filter((item) => item.allergenRisk.status === "warning" && (!dishId || item.dishId === dishId))
    .map((item) => ({
      key: `${item.dishId}:${item.ingredientId}`,
      ingredient: names.get(`${item.dishId}:${item.ingredientId}`) ?? "інгредієнт",
      product: item.match?.name ?? null,
      reasons: item.allergenRisk.warningReasons.map((reason) => describeAllergenReason(reason, item.allergenRisk.relevantAllergens)),
      allergens: item.allergenRisk.relevantAllergens,
    }));
}

/**
 * Per-ingredient allergen uncertainty (US-5.5). It lists what could not be confirmed and always asks the user to
 * read the label; the absence of warnings is never presented as a safety guarantee. `contains` lists the allergens
 * the dish itself contains, so the dish page needs one callout instead of two.
 */
export default function AllergenWarnings({ plan, dishId, contains = [] }: { plan: MealPlanResult; dishId?: string; contains?: readonly string[] }) {
  const warnings = allergenWarningsFor(plan, dishId);
  return (
    <section className="allergen-warning allergen-warning-list" aria-label="Попередження про алергени">
      <strong>Перевірте етикетку перед покупкою</strong>
      {contains.length > 0 && <b className="allergen-contains">Містить: {contains.map(formatAllergen).join(", ")}</b>}
      <span>
        {plan.allergens.length > 0 ? `Перевірено на ваші алергени: ${plan.allergens.map(formatAllergen).join(", ")}. ` : ""}
        Автоматична перевірка складу може бути неповною і не є медичною порадою.
      </span>
      {warnings.length > 0 && (
        <ul>
          {warnings.map((warning) => (
            <li key={warning.key}>
              <b>{warning.ingredient}{warning.product ? ` (${warning.product})` : ""}:</b> {warning.reasons.join("; ")}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
