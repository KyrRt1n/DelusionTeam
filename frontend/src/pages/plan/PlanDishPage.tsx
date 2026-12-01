import { Link, useParams } from "react-router-dom";

import { planRoutes } from "../../app/routes.js";
import AllergenWarnings from "../../components/mealPlan/AllergenWarnings.js";
import DishCost from "../../components/mealPlan/DishCost.js";
import NutritionPanel from "../../components/mealPlan/NutritionPanel.js";
import { PlanSavedNote } from "../../components/mealPlan/PlanContextNotes.js";
import { PlanMessage, planQueryMessage } from "../../components/mealPlan/PlanMessage.js";
import PortionControls from "../../components/mealPlan/PortionControls.js";
import ProductCardModal from "../../components/mealPlan/ProductCardModal.js";
import PlanProductPhoto from "../../components/mealPlan/PlanProductPhoto.js";
import ProductPhoto from "../../components/mealPlan/ProductPhoto.js";
import { useProductCardSelection } from "../../components/mealPlan/useProductCardSelection.js";
import { AppIcon } from "../../components/ui/AppIcon.js";
import { ButtonLink } from "../../components/ui/Button.js";
import { formatAllergen, formatAmount, formatAppliance, formatNutrient, formatNutritionSource, formatSlot } from "../../features/mealPlan/planFormat.js";
import { useMealPlanResult } from "../../features/mealPlan/useMealPlanApi.js";

export default function PlanDishPage() {
  const { planId, dishId } = useParams();
  const query = useMealPlanResult(planId);
  const card = useProductCardSelection();
  const message = planQueryMessage(query);
  if (message || !query.data || !planId) return message;

  const plan = query.data;
  const dish = plan.dishes.find((candidate) => candidate.dishId === dishId);
  if (!dish) return <PlanMessage title="Страву не знайдено" text="У цьому плані немає такої страви." />;
  const matches = new Map(plan.matchedIngredients.filter((item) => item.dishId === dish.dishId).map((item) => [item.ingredientId, item]));
  const shoppingItems = new Map(plan.shoppingList.items.map((item) => [item.providerProductId, item]));

  return (
    <main className="completion-flow-root" id="top">
      <section className="completion-screen details-screen" aria-labelledby="dish-title">
        <ButtonLink variant="text" className="completion-back" to={planRoutes.result(planId)}><AppIcon name="arrow-left" /> До меню на день</ButtonLink>
        <div className="details-main">
          <div className="detail-badges"><span>{formatSlot(dish.mealSlot)}</span><span>{dish.minutes} хв</span><span>{dish.requiredAppliances.map(formatAppliance).join(", ")}</span></div>
          <h1 id="dish-title">{dish.title}</h1>
          <p className="completion-lead">Кількості розраховано на {plan.servings} порції.</p>
          <DishCost plan={plan} dishId={dish.dishId} />
          <PlanSavedNote plan={plan} />

          <PortionControls plan={plan} />

          {dish.containsAllergens.length > 0 && (
            <div className="constraint-reminder">
              <strong>Містить: {dish.containsAllergens.map(formatAllergen).join(", ")}</strong>
              <span>Підбір враховує обрані вами алергени, але перевіряйте склад на етикетці перед покупкою.</span>
            </div>
          )}
          <AllergenWarnings plan={plan} dishId={dish.dishId} />

          <NutritionPanel nutrition={dish.nutrition} />

          <section className="content-card">
            <h2>Інгредієнти</h2>
            <ul className="ingredient-list">
              {dish.ingredients.map((ingredient) => {
                const found = matches.get(ingredient.ingredientId);
                const perServing = found?.nutrition.perServing ?? null;
                const item = found?.match ? shoppingItems.get(found.match.providerProductId) ?? null : null;
                return (
                  <li key={ingredient.ingredientId}>
                    {item
                      ? <PlanProductPhoto className="ingredient-photo" planId={planId} catalog={plan.catalog} item={item} iconSize={20} />
                      : <ProductPhoto className="ingredient-photo" src={null} name={ingredient.canonicalName} iconSize={20} />}
                    <span className="ingredient-text">
                      {ingredient.canonicalName}{ingredient.optional ? " (за бажанням)" : ""}
                      <small>
                        {item
                          ? <button type="button" className="ingredient-product-open" aria-haspopup="dialog" onClick={() => card.show(item)}>{item.name}</button>
                          : found?.match ? found.match.name : "немає в магазині"}
                        {found?.replacementOf && <em className="replacement-badge">заміна</em>}
                      </small>
                      <small>
                        {perServing && found?.nutrition.source !== "unknown"
                          ? `${formatNutrient(perServing.kcal, "ккал")} · Б ${formatNutrient(perServing.proteinG, "г")} на порцію · ${formatNutritionSource(found?.nutrition.source ?? "unknown")}`
                          : "поживність: невідомо"}
                      </small>
                    </span>
                    <strong>
                      {formatAmount(ingredient.amount, ingredient.unit)}
                      {found && <Link className="ingredient-replace-link" to={planRoutes.replacement(planId, ingredient.ingredientId)}>{found.match ? "Замінити" : "Підібрати товар"}</Link>}
                    </strong>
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
            {dish.attribution && (
              <p className="recipe-source">
                Рецепт за мотивами: {dish.attribution.name}.{" "}
                <a href={dish.attribution.url} target="_blank" rel="noopener noreferrer">Оригінальний рецепт</a>
              </p>
            )}
          </section>

          <ButtonLink fullWidth to={planRoutes.shoppingList(planId)}><AppIcon name="cart" /> Список покупок</ButtonLink>
        </div>
      </section>
      <ProductCardModal planId={planId} catalog={plan.catalog} item={card.item} open={card.open} onClose={card.close} />
    </main>
  );
}
