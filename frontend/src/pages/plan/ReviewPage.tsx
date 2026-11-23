import { useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { FlowActions, Progress } from "../../components/flow/FlowNavigation.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import { timeOptions } from "../../features/mealPlan/demoData.js";
import { hasSelectedStore } from "../../features/mealPlan/planningDraft.js";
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
          <p className="eyebrow">Крок 4 із 4</p>
          <h1 id="review-title">Перевірте налаштування</h1>
          <p>Усе можна змінити до запуску підбору.</p>
        </div>

        <div className="review-grid">
          <article className="review-card"><span>Магазин</span><h2>{form.storeName || "Магазин не обрано"}</h2><p>{form.storeMeta}</p><button type="button" onClick={() => navigate(routes.store)}>Змінити</button></article>
          <article className="review-card"><span>Кухня і час</span><h2>{form.appliances.join(", ") || "Не обрано"}</h2><p>{summary.timeLabel}</p><button type="button" onClick={() => navigate(routes.conditions)}>Змінити</button></article>
          <article className="review-card"><span>Бюджет і порції</span><h2>{summary.budgetLabel}</h2><p>{form.servings} порції</p><button type="button" onClick={() => navigate(routes.conditions)}>Змінити</button></article>
          <article className="review-card review-card-safe"><span>Ціль та обмеження</span><h2>{form.goal} · {form.priority}</h2><p>{form.peanutExcluded ? "Без арахісу" : "Арахіс не виключено"}{form.exclusions ? ` · Без: ${form.exclusions}` : ""}</p><button type="button" onClick={() => navigate(routes.restrictions)}>Змінити</button></article>
        </div>

        <div className="info-callout">Cooksi збереже ці умови, підбере страви під вашу техніку й обмеження та порахує вартість цілих упаковок у каталозі магазину (без підключеного Сільпо — демо-каталог). Для збереження плану потрібен вхід через GitHub.</div>
        {summary.errors.length > 0 && <div className="field-error" role="alert">Перед створенням плану виправте умови: {summary.errors.join(". ")}</div>}
        <FlowActions backTo={routes.restrictions} nextTo={routes.planning} nextLabel={summary.storeMissing ? "Обрати магазин" : summary.errors.length ? "Виправити умови" : "Створити план"} onNext={() => navigate(summary.storeMissing ? routes.store : summary.errors.length ? routes.conditions : routes.planning, { state: summary.errors.length && !summary.storeMissing ? { validateConditions: true } : null })} />
      </section>
    </main>
  );
}
