import { Link, useParams } from "react-router-dom";

import { planRoutes } from "../../app/routes.js";
import AllergenWarnings from "../../components/mealPlan/AllergenWarnings.js";
import CartConfirmation from "../../components/mealPlan/CartConfirmation.js";
import { PlanSavedNote, PlanStoreNote } from "../../components/mealPlan/PlanContextNotes.js";
import { planQueryMessage } from "../../components/mealPlan/PlanMessage.js";
import PlanSummary from "../../components/mealPlan/PlanSummary.js";
import ProductCardModal from "../../components/mealPlan/ProductCardModal.js";
import ShoppingListExport, { useBoughtItems } from "../../components/mealPlan/ShoppingListExport.js";
import PlanProductPhoto from "../../components/mealPlan/PlanProductPhoto.js";
import { useProductCardSelection } from "../../components/mealPlan/useProductCardSelection.js";
import { AppIcon } from "../../components/ui/AppIcon.js";
import { ButtonLink } from "../../components/ui/Button.js";
import { formatMoney } from "../../features/mealPlan/demoData.js";
import type { ShoppingItem } from "../../features/mealPlan/mealPlanClient.js";
import { formatAmount } from "../../features/mealPlan/planFormat.js";
import { useMealPlanResult } from "../../features/mealPlan/useMealPlanApi.js";

export default function ShoppingListPage() {
  const { planId } = useParams();
  const query = useMealPlanResult(planId);
  const card = useProductCardSelection();
  const { bought, toggle } = useBoughtItems(planId ?? "");
  const message = planQueryMessage(query);
  if (message || !query.data || !planId) return message;

  const plan = query.data;
  const names = new Map(
    plan.dishes.flatMap((dish) =>
      dish.ingredients.map((ingredient) => [ingredient.ingredientId, `${ingredient.canonicalName}${ingredient.optional ? " (за бажанням)" : ""}`] as const),
    ),
  );
  const dishTitles = new Map(plan.dishes.flatMap((dish) => dish.ingredients.map((ingredient) => [ingredient.ingredientId, dish.title] as const)));
  // One product can cover the same ingredient in several dishes (e.g. oil); add the dish so the links differ.
  const replaceLabel = (item: ShoppingItem, ingredientId: string) => {
    if (item.ingredientIds.length < 2) return "Замінити товар";
    const name = names.get(ingredientId) ?? "інгредієнт";
    const sameName = item.ingredientIds.filter((id) => (names.get(id) ?? "інгредієнт") === name).length > 1;
    const dish = dishTitles.get(ingredientId);
    return `Замінити для «${name}»${sameName && dish ? ` (${dish})` : ""}`;
  };
  const { items, missingIngredientIds, isComplete } = plan.shoppingList;

  return (
    <main className="completion-flow-root" id="top">
      <section className="completion-screen cart-screen shopping-screen" aria-labelledby="cart-title">
        <ButtonLink variant="text" className="completion-back" to={planRoutes.result(planId)}><AppIcon name="arrow-left" /> До меню на день</ButtonLink>
        <div className="completion-heading">
          <h1 id="cart-title">Список покупок</h1>
          <PlanStoreNote plan={plan} />
        </div>
        <PlanSavedNote plan={plan} />
        <ShoppingListExport plan={plan} />

        <div className="cart-layout">
          <div className="cart-main">
            <h2 className="section-title">Товари: {items.length}{bought.size > 0 ? ` · куплено ${items.filter((item) => bought.has(item.providerProductId)).length}` : ""}</h2>
            {missingIngredientIds.length > 0 && (
              <section className="allergen-warning shopping-missing" aria-labelledby="shopping-missing-title">
                <strong id="shopping-missing-title">Не підібрано в цьому магазині</strong>
                <ul>
                  {missingIngredientIds.map((id) => (
                    <li key={id}><Link to={planRoutes.replacement(planId, id)}>Підібрати товар для «{names.get(id) ?? "інгредієнт"}»</Link></li>
                  ))}
                </ul>
              </section>
            )}
            <AllergenWarnings plan={plan} />

            <div className="cart-products">
              {items.map((item) => (
                <article className={`shopping-item${bought.has(item.providerProductId) ? " is-bought" : ""}`} key={item.providerProductId}>
                  <div className="shopping-item-heading">
                    <button type="button" className="shopping-product-open" aria-haspopup="dialog" onClick={() => card.show(item)}>
                      <PlanProductPhoto className="cart-product-photo" planId={planId} catalog={plan.catalog} item={item} />
                      <span><strong>{item.name}</strong><small>Деталі товару <AppIcon name="arrow-right" size={14} /></small></span>
                    </button>
                    <div className="shopping-item-price"><strong>{formatMoney(item.lineTotal)}</strong><small>{formatMoney(item.price)} за упаковку</small></div>
                  </div>
                  <dl className="shopping-amounts">
                    <div><dt>Купити</dt><dd>{item.quantity} × {formatAmount(item.packageSize, item.packageUnit)}</dd></div>
                    <div><dt>Для рецепта</dt><dd>{formatAmount(item.requiredAmount, item.baseUnit)}</dd></div>
                    <div><dt>Залишиться</dt><dd>{formatAmount(item.leftoverAmount, item.baseUnit)}</dd></div>
                  </dl>
                  <div className="shopping-item-actions">
                    {item.replacementOf && <em className="replacement-badge">заміна</em>}
                    <span className="replace-links">
                      {item.ingredientIds.map((ingredientId) => (
                        <Link key={ingredientId} to={planRoutes.replacement(planId, ingredientId)}>
                          {replaceLabel(item, ingredientId)}
                        </Link>
                      ))}
                    </span>
                    <label className="shopping-bought"><input type="checkbox" checked={bought.has(item.providerProductId)} onChange={() => toggle(item.providerProductId)} /> Куплено</label>
                  </div>
                </article>
              ))}
            </div>
          </div>

          <aside className="cart-confirmation">
            <h2>Розрахунок вартості</h2>
            <PlanSummary summary={plan.summary} isComplete={isComplete} missingCount={missingIngredientIds.length} />
            <CartConfirmation plan={plan} />
          </aside>
        </div>
      </section>
      <ProductCardModal
        planId={planId}
        catalog={plan.catalog}
        item={card.item}
        open={card.open}
        onClose={card.close}
      />
    </main>
  );
}
