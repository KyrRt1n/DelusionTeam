import { useParams } from "react-router-dom";

import { planRoutes } from "../../app/routes.js";
import { planQueryMessage } from "../../components/mealPlan/PlanMessage.js";
import PlanSummary from "../../components/mealPlan/PlanSummary.js";
import { AppIcon } from "../../components/ui/AppIcon.js";
import { ButtonLink } from "../../components/ui/Button.js";
import { formatMoney } from "../../features/mealPlan/demoData.js";
import { describePurchase } from "../../features/mealPlan/planFormat.js";
import { useMealPlanResult } from "../../features/mealPlan/useMealPlanApi.js";

export default function ShoppingListPage() {
  const { planId } = useParams();
  const query = useMealPlanResult(planId);
  const message = planQueryMessage(query);
  if (message || !query.data || !planId) return message;

  const plan = query.data;
  const names = new Map(
    plan.dishes.flatMap((dish) =>
      dish.ingredients.map((ingredient) => [ingredient.ingredientId, `${ingredient.canonicalName}${ingredient.optional ? " (за бажанням)" : ""}`] as const),
    ),
  );
  const { items, missingIngredientIds, isComplete } = plan.shoppingList;

  return (
    <main className="completion-flow-root" id="top">
      <section className="completion-screen cart-screen" aria-labelledby="cart-title">
        <ButtonLink variant="text" className="completion-back" to={planRoutes.result(planId)}><AppIcon name="arrow-left" /> До меню на день</ButtonLink>
        <div className="completion-heading">
          <p className="eyebrow">Список покупок</p>
          <h1 id="cart-title">Що купити</h1>
          <p>Цілі упаковки для всіх страв плану. Запис у кошик магазину поки недоступний: сценарій завершується цим списком.</p>
        </div>

        <div className="cart-layout">
          <div className="cart-main">
            <div className="allergen-warning"><strong>Перевірте етикетки перед покупкою</strong><span>Автоматична перевірка може бути неповною. Люди з алергіями мають самостійно перевірити склад товарів.</span></div>

            <h2 className="section-title">Товари: {items.length}</h2>
            <div className="cart-products">
              {items.map((item) => (
                <article className="cart-product" key={item.providerProductId}>
                  <span className="product-icon" aria-hidden="true"><AppIcon name="package" /></span>
                  <span>
                    <strong>{item.name}</strong>
                    <small>{describePurchase(item)}</small>
                    {item.replacementOf && <em>Замінено на дешевший товар</em>}
                  </span>
                  <b>{formatMoney(item.lineTotal)}<small> ({formatMoney(item.price)} за уп.)</small></b>
                </article>
              ))}
            </div>

            {missingIngredientIds.length > 0 && (
              <div className="allergen-warning" role="status">
                <strong>Немає в магазині</strong>
                <span>{missingIngredientIds.map((id) => names.get(id) ?? id).join(", ")}</span>
              </div>
            )}
          </div>

          <aside className="cart-confirmation">
            <h2>Розрахунок вартості</h2>
            <PlanSummary summary={plan.summary} isComplete={isComplete} />
            <p className="button-help">Ціни й наявність — з тестового каталогу, не з реального магазину.</p>
          </aside>
        </div>
      </section>
    </main>
  );
}
