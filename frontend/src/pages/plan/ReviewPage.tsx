import { useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { FlowActions, Progress } from "../../components/flow/FlowNavigation.js";
import { AppIcon } from "../../components/ui/AppIcon.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import { timeOptions } from "../../features/mealPlan/demoData.js";
import { hasSelectedStore } from "../../features/mealPlan/planningDraft.js";
import { formatAllergen, formatServings } from "../../features/mealPlan/planFormat.js";
import type { MealPlanForm } from "../../features/mealPlan/types.js";
import { validateMealPlanConditions } from "../../features/mealPlan/validation.js";

export function getReviewSummary(form: Pick<MealPlanForm, "appliances" | "budget" | "maxMinutes"> & Partial<Pick<MealPlanForm, "storeId">>) {
  const errors = validateMealPlanConditions(form);
  const storeMissing = form.storeId !== undefined && !hasSelectedStore({ storeId: form.storeId });
  return {
    budgetLabel: errors.budget ? "Уточніть бюджет" : `${form.budget.toFixed(0)} грн`,
    timeLabel: timeOptions.find((option) => option.value === form.maxMinutes)?.label ?? `До ${form.maxMinutes} хвилин`,
    errors: [...(storeMissing ? ["Оберіть магазин"] : []), ...Object.values(errors)],
    storeMissing,
    /** which review cards hold a blocking problem */
    invalid: { store: storeMissing, kitchen: Boolean(errors.appliances), budget: Boolean(errors.budget) },
  };
}

export default function ReviewPage() {
  const navigate = useNavigate();
  const { form } = useMealPlan();
  const summary = getReviewSummary(form);

  return (
    <main className="flow-page" id="top">
      <Progress step={4} />
      <section className="flow-panel" aria-labelledby="review-title">
        <div className="flow-heading">
          <p className="eyebrow flow-step-count">Крок 4 із 4</p>
          <h1 id="review-title">Перевірте налаштування</h1>
        </div>

        <div className="review-grid">
          <article className={`review-card${summary.invalid.store ? " is-invalid" : ""}`}><span>Магазин</span><h2>{form.storeName || "Магазин не обрано"}</h2><p>{form.storeMeta}</p><button type="button" onClick={() => navigate(routes.store)}>Змінити</button></article>
          <article className={`review-card${summary.invalid.kitchen ? " is-invalid" : ""}`}><span>Кухня і час</span><h2>{form.appliances.join(", ") || "Не обрано"}</h2><p>{summary.timeLabel}</p><button type="button" onClick={() => navigate(routes.conditions)}>Змінити</button></article>
          <article className={`review-card${summary.invalid.budget ? " is-invalid" : ""}`}><span>Бюджет і порції</span><h2>{summary.budgetLabel}</h2><p>{formatServings(form.servings)}</p><button type="button" onClick={() => navigate(routes.conditions)}>Змінити</button></article>
          <article className="review-card review-card-safe"><span>Ціль та обмеження</span><h2>{form.goal} · {form.priority}</h2><p>{form.allergens.length ? `Без: ${form.allergens.map(formatAllergen).join(", ")}` : "Алергени не виключено"}{form.exclusions ? ` · Не хочу: ${form.exclusions}` : ""}</p><button type="button" onClick={() => navigate(routes.restrictions)}>Змінити</button></article>
        </div>

        {summary.errors.length > 0
          ? <div className="flow-alert" role="alert"><AppIcon name="warning" /><p>Перед створенням плану виправте умови: {summary.errors.join(". ")}.</p></div>
          : <p className="info-callout" role="note">Ці умови збережуться як ваші налаштування, і з них почнеться наступний план.</p>}
        <FlowActions backTo={routes.restrictions} nextTo={routes.planning} nextLabel={summary.storeMissing ? "Обрати магазин" : summary.errors.length ? "Виправити умови" : "Створити план"} onNext={() => navigate(summary.storeMissing ? routes.store : summary.errors.length ? routes.conditions : routes.planning, { state: summary.errors.length && !summary.storeMissing ? { validateConditions: true } : null })} />
      </section>
    </main>
  );
}
