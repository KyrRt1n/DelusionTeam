import { routes } from "../../app/routes.js";
import DishCard from "../../components/mealPlan/DishCard.js";
import { ButtonLink } from "../../components/ui/Button.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";

export default function ResultsPage() {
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
          <DishCard badge="Рекомендуємо" photoClassName="meal-photo-chicken" title="Куряче філе з гречкою та овочами" meta="25 хв · Плита · 2 порції" calories="≈ 620" protein="42 г" price="216,40 грн" remaining="33,60 грн" to={routes.dish} />
          <DishCard badge="Економний варіант" badgeTone="neutral" photoClassName="meal-photo-omelette" title="Омлет з тунцем та зеленню" meta="20 хв · Плита · 2 порції" calories="≈ 510" protein="35 г" price="198,70 грн" remaining="51,30 грн" to={routes.secondDish} actionVariant="secondary" />
        </div>
        <p className="result-note">* Орієнтовне значення для демонстрації. Не є медичною або дієтологічною рекомендацією.</p>
        <ButtonLink variant="text" to={routes.home}>← Повернутися на головну</ButtonLink>
      </section>
    </main>
  );
}
