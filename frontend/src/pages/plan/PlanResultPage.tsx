import { useParams } from "react-router-dom";

import { planRoutes, routes } from "../../app/routes.js";
import AllergenWarnings from "../../components/mealPlan/AllergenWarnings.js";
import NutritionPanel from "../../components/mealPlan/NutritionPanel.js";
import { PlanSavedNote } from "../../components/mealPlan/PlanContextNotes.js";
import { planQueryMessage } from "../../components/mealPlan/PlanMessage.js";
import PlanSummary from "../../components/mealPlan/PlanSummary.js";
import PortionControls from "../../components/mealPlan/PortionControls.js";
import { AppIcon } from "../../components/ui/AppIcon.js";
import { ButtonLink } from "../../components/ui/Button.js";
import { formatMoney } from "../../features/mealPlan/demoData.js";
import { formatAppliance, formatNutrient, formatNutritionSource, formatSlot } from "../../features/mealPlan/planFormat.js";
import { useMealPlanResult } from "../../features/mealPlan/useMealPlanApi.js";

export default function PlanResultPage() {
  const { planId } = useParams();
  const query = useMealPlanResult(planId);
  const message = planQueryMessage(query);
  if (message || !query.data || !planId) return message;
  const plan = query.data;

  return (
    <main className="flow-page" id="top">
      <section className="flow-panel results-panel" aria-labelledby="results-title">
        <div className="flow-heading">
          <p className="eyebrow">Збережений план</p>
          <h1 id="results-title">Ваше меню на день</h1>
          <p>Страви підібрані під вашу техніку, час і обмеження; кількість і ціни рахуються за цілими упаковками каталогу магазину.</p>
        </div>

        <PlanSavedNote plan={plan} />

        <div className="summary-strip">
          <span>{plan.servings} порції</span><span>{plan.dishes.length} {plan.dishes.length === 1 ? "страва" : "страви"}</span><span>{formatMoney(plan.summary.budget)}</span>
        </div>

        <PortionControls plan={plan} />

        <div className="meal-grid">
          {plan.dishes.map((dish) => (
            <article className="meal-card" key={dish.dishId}>
              <div className="meal-content">
                <div className="detail-badges"><span>{formatSlot(dish.mealSlot)}</span></div>
                <h2>{dish.title}</h2>
                <p>{dish.minutes} хв · {dish.requiredAppliances.map(formatAppliance).join(", ")} · {plan.servings} порції</p>
                <p>
                  {dish.nutrition.source === "unknown" || !dish.nutrition.perServing
                    ? "Поживність: невідомо"
                    : `${formatNutrient(dish.nutrition.perServing.kcal, "ккал")} на порцію · ${formatNutritionSource(dish.nutrition.source)}${dish.nutrition.isComplete ? "" : " · дані неповні"}`}
                </p>
                <p>Інгредієнтів: {dish.ingredients.length}{dish.containsAllergens.length > 0 ? " · містить алергени, перевірте список" : ""}</p>
                <ButtonLink variant="secondary" to={planRoutes.dish(planId, dish.dishId)}>Переглянути страву <AppIcon name="arrow-right" size={17} /></ButtonLink>
              </div>
            </article>
          ))}
        </div>

        <NutritionPanel nutrition={plan.nutrition} label="Поживність плану на порцію" />
        <AllergenWarnings plan={plan} />

        <div className="content-card">
          <PlanSummary summary={plan.summary} isComplete={plan.shoppingList.isComplete} />
          <ButtonLink fullWidth to={planRoutes.shoppingList(planId)}><AppIcon name="cart" /> Список покупок</ButtonLink>
        </div>
        <p className="result-note">Це не медична й не дієтологічна рекомендація.</p>
        <div className="flow-actions">
          <ButtonLink variant="text" to={routes.home}><AppIcon name="arrow-left" /> На головну</ButtonLink>
          <ButtonLink variant="secondary" to={routes.plans}><AppIcon name="plans" /> Мої плани</ButtonLink>
        </div>
      </section>
    </main>
  );
}
