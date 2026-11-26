import { AppIcon } from "../../components/ui/AppIcon.js";
import { routes } from "../../app/routes.js";
import DishCard from "../../components/mealPlan/DishCard.js";
import { ButtonLink } from "../../components/ui/Button.js";
import { demoServings, formatDemoBudgetStatus, formatMoney, omeletteTotal } from "../../features/mealPlan/demoData.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";

export default function ResultsPage() {
  const { form, total } = useMealPlan();

  return (
    <main className="flow-page" id="top">
      <section className="flow-panel results-panel" aria-labelledby="results-title">
        <div className="flow-heading">
          <h1 id="results-title">Приклад вечері</h1>
          <p>Дві страви на вибір із рецептами та списками покупок. Ціни й наявність умовні.</p>
        </div>

        <div className="summary-strip">
          <strong>Демо-дані</strong><span>{demoServings} порції</span><span>Бюджет прикладу · {formatMoney(form.budget)}</span>
        </div>

        <div className="meal-grid">
          <DishCard dish="chicken" badge="Рекомендуємо" photoClassName="meal-photo-chicken" title="Куряче філе з гречкою та овочами" meta={`25 хв · Плита · ${demoServings} порції`} calories="≈ 620" protein="42 г" price={formatMoney(total)} remaining={formatDemoBudgetStatus(form.budget, total)} overBudget={form.budget < total} to={routes.dish} />
          <DishCard dish="omelette" badge="Економний варіант" badgeTone="neutral" photoClassName="meal-photo-omelette" title="Омлет з тунцем та зеленню" meta={`20 хв · Плита · ${demoServings} порції`} calories="≈ 510" protein="35 г" price={formatMoney(omeletteTotal)} remaining={formatDemoBudgetStatus(form.budget, omeletteTotal)} overBudget={form.budget < omeletteTotal} to={routes.secondDish} actionVariant="secondary" />
        </div>
        <p className="result-note">* Орієнтовна поживність на порцію.</p>
        <div className="hero-actions">
          <ButtonLink to={routes.store}>Створити свій план <AppIcon name="arrow-right" /></ButtonLink>
          <ButtonLink variant="secondary" to={routes.home}>На головну</ButtonLink>
        </div>
      </section>
    </main>
  );
}
