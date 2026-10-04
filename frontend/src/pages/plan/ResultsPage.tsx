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
          <p className="eyebrow">Demo-результат</p>
          <h1 id="results-title">Ваші варіанти вечері</h1>
          <p>Приклади для перевірки інтерфейсу. Ціни, наявність і поживність не перевірялися в реальному каталозі.</p>
        </div>

        <div className="summary-strip">
          <span>{form.servings} порції</span><span>до {form.maxMinutes} хв</span><span>{form.budget.toFixed(0)} грн</span><span>{form.priority.toLowerCase()}</span><strong>Демо-дані</strong>
        </div>

        <div className="meal-grid">
          <DishCard dish="chicken" badge="Рекомендуємо" photoClassName="meal-photo-chicken" title="Куряче філе з гречкою та овочами" meta={`25 хв · Плита · ${demoServings} порції`} calories="≈ 620" protein="42 г" price={formatMoney(total)} remaining={formatDemoBudgetStatus(form.budget, total)} overBudget={form.budget < total} to={routes.dish} />
          <DishCard dish="omelette" badge="Економний варіант" badgeTone="neutral" photoClassName="meal-photo-omelette" title="Омлет з тунцем та зеленню" meta={`20 хв · Плита · ${demoServings} порції`} calories="≈ 510" protein="35 г" price={formatMoney(omeletteTotal)} remaining={formatDemoBudgetStatus(form.budget, omeletteTotal)} overBudget={form.budget < omeletteTotal} to={routes.secondDish} actionVariant="secondary" />
        </div>
        <p className="result-note">* Орієнтовне значення для демонстрації на {demoServings} порції. Обрані {form.servings} порції backend перерахує після інтеграції. Не є медичною або дієтологічною рекомендацією.</p>
        <ButtonLink variant="text" to={routes.home}><AppIcon name="arrow-left" /> Повернутися на головну</ButtonLink>
      </section>
    </main>
  );
}
