import type { NutritionTotals } from "../../features/mealPlan/mealPlanClient.js";
import { formatNutrient, formatNutritionSource } from "../../features/mealPlan/planFormat.js";

/**
 * Per-serving kcal/protein/fat/carbs with the source (AC-US-5.4-01). An incomplete sum is labelled as such and
 * an entirely unknown one shows no numbers at all — never zeros in place of missing data (AC-US-5.4-02).
 */
export default function NutritionPanel({ nutrition, label = "Поживність на порцію" }: { nutrition: NutritionTotals; label?: string }) {
  const values = nutrition.perServing;
  const unknown = nutrition.source === "unknown" || values === null;
  return (
    <section className="nutrition-panel" aria-label={label}>
      <div className="nutrition-panel-heading">
        <strong>{label}</strong>
        <span className={`nutrition-source nutrition-source--${nutrition.source}`}>{formatNutritionSource(nutrition.source)}</span>
      </div>
      {unknown || !values ? (
        <p className="source-note">Даних про поживність немає — значення не показуємо, щоб не вводити в оману.</p>
      ) : (
        <div className="nutrition-grid">
          <span><small>Калорії{nutrition.isComplete ? "" : "*"}</small><strong>{formatNutrient(values.kcal, "ккал")}</strong></span>
          <span><small>Білки{nutrition.isComplete ? "" : "*"}</small><strong>{formatNutrient(values.proteinG, "г")}</strong></span>
          <span><small>Жири{nutrition.isComplete ? "" : "*"}</small><strong>{formatNutrient(values.fatG, "г")}</strong></span>
          <span><small>Вуглеводи{nutrition.isComplete ? "" : "*"}</small><strong>{formatNutrient(values.carbsG, "г")}</strong></span>
        </div>
      )}
      {!nutrition.isComplete && !unknown && (
        <p className="nutrition-incomplete" role="note">* дані неповні — враховано не всі інгредієнти ({nutrition.unknownIngredientIds.length} без даних). Фактичні значення можуть бути вищими.</p>
      )}
      <p className="source-note">Це орієнтовні значення, а не медична чи дієтологічна рекомендація.</p>
    </section>
  );
}
