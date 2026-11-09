import { useParams } from "react-router-dom";

import { planRoutes } from "../../app/routes.js";
import { PlanMessage, planQueryMessage } from "../../components/mealPlan/PlanMessage.js";
import { AppIcon } from "../../components/ui/AppIcon.js";
import { ButtonLink } from "../../components/ui/Button.js";
import { formatAllergen, formatAmount, formatAppliance, formatSlot } from "../../features/mealPlan/planFormat.js";
import { useMealPlanResult } from "../../features/mealPlan/useMealPlanApi.js";

export default function PlanDishPage() {
  const { planId, dishId } = useParams();
  const query = useMealPlanResult(planId);
  const message = planQueryMessage(query);
  if (message || !query.data || !planId) return message;

  const plan = query.data;
  const dish = plan.dishes.find((candidate) => candidate.dishId === dishId);
  if (!dish) return <PlanMessage title="Страву не знайдено" text="У цьому плані немає такої страви." />;
  const matches = new Map(plan.matchedIngredients.map((item) => [item.ingredientId, item]));

  return (
    <main className="completion-flow-root" id="top">
      <section className="completion-screen details-screen" aria-labelledby="dish-title">
        <ButtonLink variant="text" className="completion-back" to={planRoutes.result(planId)}><AppIcon name="arrow-left" /> До меню на день</ButtonLink>
        <div className="details-main">
          <div className="detail-badges"><span>{formatSlot(dish.mealSlot)}</span><span>{dish.minutes} хв</span><span>{dish.requiredAppliances.map(formatAppliance).join(", ")}</span></div>
          <h1 id="dish-title">{dish.title}</h1>
          <p className="completion-lead">Кількості розраховано на {plan.servings} порції.</p>

          {dish.containsAllergens.length > 0 && (
            <div className="constraint-reminder">
              <strong>Містить: {dish.containsAllergens.map(formatAllergen).join(", ")}</strong>
              <span>Підбір враховує обрані вами алергени, але перевіряйте склад на етикетці перед покупкою.</span>
            </div>
          )}

          <section className="content-card">
            <h2>Інгредієнти</h2>
            <ul className="ingredient-list">
              {dish.ingredients.map((ingredient) => {
                const found = matches.get(ingredient.ingredientId);
                return (
                  <li key={ingredient.ingredientId}>
                    <span>{ingredient.canonicalName}{ingredient.optional ? " (за бажанням)" : ""}<small>{found?.match ? found.match.name : "немає в магазині"}</small></span>
                    <strong>{formatAmount(ingredient.amount, ingredient.unit)}</strong>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="content-card">
            <h2>Покрокове приготування</h2>
            <ol className="recipe-list">
              {dish.steps.map((step) => (
                <li key={step.order}><span>{step.order}</span><div><p>{step.instruction}</p></div></li>
              ))}
            </ol>
          </section>

          <p className="source-note">Поживність не показана: перевірених даних каталог не надає.</p>
          <ButtonLink fullWidth to={planRoutes.shoppingList(planId)}><AppIcon name="cart" /> Список покупок</ButtonLink>
        </div>
      </section>
    </main>
  );
}
