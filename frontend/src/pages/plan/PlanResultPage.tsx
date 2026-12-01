import { useParams } from "react-router-dom";

import chickenPhoto from "../../assets/images/chicken-buckwheat.webp";
import omelettePhoto from "../../assets/images/tuna-omelette.webp";
import { planRoutes, routes } from "../../app/routes.js";
import AllergenWarnings from "../../components/mealPlan/AllergenWarnings.js";
import DishAlternatives from "../../components/mealPlan/DishAlternatives.js";
import DishCost from "../../components/mealPlan/DishCost.js";
import NutritionPanel from "../../components/mealPlan/NutritionPanel.js";
import { PlanSavedNote, PlanStoreNote } from "../../components/mealPlan/PlanContextNotes.js";
import { planQueryMessage } from "../../components/mealPlan/PlanMessage.js";
import PlanSummary from "../../components/mealPlan/PlanSummary.js";
import PortionControls from "../../components/mealPlan/PortionControls.js";
import { AppIcon } from "../../components/ui/AppIcon.js";
import { ButtonLink } from "../../components/ui/Button.js";
import type { PlanGeneration } from "../../features/mealPlan/mealPlanClient.js";
import { formatAppliance, formatNutrient, formatNutritionSource, formatSlot } from "../../features/mealPlan/planFormat.js";
import { useMealPlanResult } from "../../features/mealPlan/useMealPlanApi.js";

const dishPhotos = new Map([
  ["Куряче філе з гречкою та овочами", chickenPhoto],
  ["Омлет з тунцем та зеленню", omelettePhoto],
]);

const fallbackMessages: Record<Extract<PlanGeneration, { status: "fallback" }>["reason"], string> = {
  cli_failed: "Codex не зміг доповнити меню. Показуємо готову страву, що відповідає вашим умовам.",
  draft_rejected: "Рецепт від Codex не пройшов перевірку. Показуємо готову страву.",
  plan_ineligible: "Для рецепта від Codex не вдалося зібрати кошик за вашими умовами. Показуємо готову страву.",
  duplicates: "Codex запропонував повтор. Показуємо готову страву, що відповідає вашим умовам.",
};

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
          <h1 id="results-title">Ваше меню на день</h1>
        </div>

        <section className="plan-purchase-overview" aria-labelledby="plan-purchases-title">
          <div className="plan-purchase-action">
            <h2 id="plan-purchases-title">Покупки за планом</h2>
            <PlanStoreNote plan={plan} />
            <ButtonLink to={planRoutes.shoppingList(planId)}><AppIcon name="cart" /> Список покупок</ButtonLink>
          </div>
          <div className="plan-purchase-summary">
            <PlanSummary summary={plan.summary} isComplete={plan.shoppingList.isComplete} missingCount={plan.shoppingList.missingIngredientIds.length} />
          </div>
        </section>

        <PlanSavedNote plan={plan} />
        {plan.generation?.status === "fallback" && (
          <p className="content-card" role="status">{fallbackMessages[plan.generation.reason]}</p>
        )}
        <div className="summary-strip">
          <span>{plan.servings} порції</span><span>{plan.dishes.length} {plan.dishes.length === 1 ? "страва" : "страви"}</span>
        </div>

        <PortionControls plan={plan} />

        <div className="meal-grid plan-result-meals">
          {plan.dishes.map((dish) => {
            const photo = dishPhotos.get(dish.title);
            return <article className="meal-card" key={dish.dishId}>
              {photo && <img className="plan-meal-photo" src={photo} alt="" loading="lazy" />}
              <div className="meal-content">
                <div className="detail-badges">
                  <span>{formatSlot(dish.mealSlot)}</span>
                  <span>{dish.source === "codex" ? "Згенеровано Codex" : "Готовий рецепт"}</span>
                </div>
                <h2>{dish.title}</h2>
                <p>{dish.minutes} хв · {dish.requiredAppliances.map(formatAppliance).join(", ")} · {plan.servings} порції</p>
                <p>
                  {dish.nutrition.source === "unknown" || !dish.nutrition.perServing
                    ? "Поживність: невідомо"
                    : `${formatNutrient(dish.nutrition.perServing.kcal, "ккал")} на порцію · ${formatNutritionSource(dish.nutrition.source)}${dish.nutrition.isComplete ? "" : " · дані неповні"}`}
                </p>
                <p>Інгредієнтів: {dish.ingredients.length}{dish.containsAllergens.length > 0 ? " · містить алергени, перевірте список" : ""}</p>
                <DishCost plan={plan} dishId={dish.dishId} />
                <DishAlternatives planId={planId} dishId={dish.dishId} dishTitle={dish.title} />
                <ButtonLink variant="secondary" to={planRoutes.dish(planId, dish.dishId)}>Переглянути страву <AppIcon name="arrow-right" size={17} /></ButtonLink>
              </div>
            </article>;
          })}
        </div>

        <NutritionPanel nutrition={plan.nutrition} label="Поживність плану на порцію" />
        <AllergenWarnings plan={plan} />

        <div className="flow-actions">
          <ButtonLink variant="text" to={routes.home}><AppIcon name="arrow-left" /> На головну</ButtonLink>
          <ButtonLink variant="secondary" to={routes.plans}><AppIcon name="plans" /> Мої плани</ButtonLink>
        </div>
      </section>
    </main>
  );
}
