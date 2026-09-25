import { useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { FlowActions, Progress } from "../../components/flow/FlowNavigation.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";

export default function ReviewPage() {
  const navigate = useNavigate();
  const { form, selectedStore } = useMealPlan();

  return (
    <main className="flow-page" id="top">
      <Progress step={4} />
      <section className="flow-panel" aria-labelledby="review-title">
        <div className="flow-heading">
          <p className="eyebrow">Крок 4 із 4</p>
          <h1 id="review-title">Перевірте налаштування</h1>
          <p>Усе можна змінити до запуску демонстраційного підбору.</p>
        </div>

        <div className="review-grid">
          <article className="review-card"><span>Магазин</span><h2>{selectedStore.name}</h2><p>{selectedStore.meta}</p><button type="button" onClick={() => navigate(routes.store)}>Змінити</button></article>
          <article className="review-card"><span>Кухня і час</span><h2>{form.appliances.join(", ") || "Не обрано"}</h2><p>До {form.maxMinutes} хвилин</p><button type="button" onClick={() => navigate(routes.conditions)}>Змінити</button></article>
          <article className="review-card"><span>Бюджет і порції</span><h2>{form.budget.toFixed(0)} грн</h2><p>{form.servings} порції</p><button type="button" onClick={() => navigate(routes.conditions)}>Змінити</button></article>
          <article className="review-card review-card-safe"><span>Ціль та обмеження</span><h2>{form.goal} · {form.priority}</h2><p>{form.peanutExcluded ? "Без арахісу" : "Арахіс не виключено"}{form.exclusions ? ` · Без: ${form.exclusions}` : ""}</p><button type="button" onClick={() => navigate(routes.restrictions)}>Змінити</button></article>
        </div>

        <div className="info-callout">Cooksi покаже 2 демонстраційні варіанти, перевірить обрану техніку й обмеження та перерахує вартість цілих упаковок.</div>
        <FlowActions backTo={routes.restrictions} nextTo={routes.planning} nextLabel="Створити demo-план" />
      </section>
    </main>
  );
}
