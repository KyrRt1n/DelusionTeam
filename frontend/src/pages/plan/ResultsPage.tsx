import { useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";

export default function ResultsPage() {
  const navigate = useNavigate();
  const { form } = useMealPlan();

  return (
    <main className="flow-page" id="top">
      <section className="flow-panel results-panel" aria-labelledby="results-title">
        <div className="flow-heading">
          <p className="eyebrow">Demo-результат</p>
          <h1 id="results-title">Ваші варіанти вечері</h1>
          <p>Приклади для перевірки інтерфейсу. Ціни, наявність і поживність не перевірялися в реальному каталозі.</p>
        </div>

        <div className="summary-strip">
          <span>{form.servings} порції</span><span>до {form.maxMinutes} хв</span><span>{form.budget.toFixed(0)} грн</span><span>{form.priority.toLowerCase()}</span><strong>Демо-дані</strong>
        </div>

        <div className="meal-grid">
          <article className="meal-card is-recommended">
            <span className="meal-badge">Рекомендуємо</span>
            <div className="meal-photo meal-photo-chicken" role="img" aria-label="Куряче філе з гречкою та овочами" />
            <div className="meal-content"><h2>Куряче філе з гречкою та овочами</h2><p>25 хв · Плита · 2 порції</p><div className="meal-metrics"><span><strong>≈ 620</strong><small>ккал / порція*</small></span><span><strong>42 г</strong><small>білка*</small></span></div><div className="meal-price"><span><strong>216,40 грн</strong><small>за демонстраційні покупки</small></span><em>33,60 грн залишиться</em></div><button className="primary-button" type="button" onClick={() => navigate(routes.dish)}>Переглянути страву</button></div>
          </article>
          <article className="meal-card">
            <span className="meal-badge meal-badge-neutral">Економний варіант</span>
            <div className="meal-photo meal-photo-omelette" role="img" aria-label="Омлет з тунцем та зеленню" />
            <div className="meal-content"><h2>Омлет з тунцем та зеленню</h2><p>20 хв · Плита · 2 порції</p><div className="meal-metrics"><span><strong>≈ 510</strong><small>ккал / порція*</small></span><span><strong>35 г</strong><small>білка*</small></span></div><div className="meal-price"><span><strong>198,70 грн</strong><small>за демонстраційні покупки</small></span><em>51,30 грн залишиться</em></div><button className="secondary-button" type="button" onClick={() => navigate(routes.secondDish)}>Переглянути страву</button></div>
          </article>
        </div>
        <p className="result-note">* Орієнтовне значення для демонстрації. Не є медичною або дієтологічною рекомендацією.</p>
        <button className="text-button" type="button" onClick={() => navigate(routes.home)}>← Повернутися на головну</button>
      </section>
    </main>
  );
}
