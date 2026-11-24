import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import { planRoutes } from "../../app/routes.js";
import AllergenWarnings from "../../components/mealPlan/AllergenWarnings.js";
import { PlanSavedNote } from "../../components/mealPlan/PlanContextNotes.js";
import { planQueryMessage } from "../../components/mealPlan/PlanMessage.js";
import PlanSummary from "../../components/mealPlan/PlanSummary.js";
import ProductCardModal from "../../components/mealPlan/ProductCardModal.js";
import ProductPhoto from "../../components/mealPlan/ProductPhoto.js";
import { AppIcon } from "../../components/ui/AppIcon.js";
import { ButtonLink } from "../../components/ui/Button.js";
import { formatMoney } from "../../features/mealPlan/demoData.js";
import type { ShoppingItem } from "../../features/mealPlan/mealPlanClient.js";
import { describePurchase } from "../../features/mealPlan/planFormat.js";
import { useMealPlanResult } from "../../features/mealPlan/useMealPlanApi.js";

export default function ShoppingListPage() {
  const { planId } = useParams();
  const query = useMealPlanResult(planId);
  const [selected, setSelected] = useState<{ item: ShoppingItem; open: boolean } | null>(null);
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
    if (item.ingredientIds.length < 2) return "Замінити";
    const name = names.get(ingredientId) ?? "інгредієнт";
    const sameName = item.ingredientIds.filter((id) => (names.get(id) ?? "інгредієнт") === name).length > 1;
    const dish = dishTitles.get(ingredientId);
    return `Замінити для: ${name}${sameName && dish ? ` (${dish})` : ""}`;
  };
  const { items, missingIngredientIds, isComplete } = plan.shoppingList;

  return (
    <main className="completion-flow-root" id="top">
      <section className="completion-screen cart-screen" aria-labelledby="cart-title">
        <ButtonLink variant="text" className="completion-back" to={planRoutes.result(planId)}><AppIcon name="arrow-left" /> До меню на день</ButtonLink>
        <div className="completion-heading">
          <h1 id="cart-title">Список покупок</h1>
        </div>
        <PlanSavedNote plan={plan} />

        <div className="cart-layout">
          <div className="cart-main">
            <AllergenWarnings plan={plan} />

            <h2 className="section-title">Товари: {items.length}</h2>
            <div className="cart-products">
              {items.map((item) => (
                <article className="cart-product" key={item.providerProductId}>
                  <ProductPhoto className="cart-product-photo" key={item.imageUrl ?? "none"} src={item.imageUrl} name={item.name} />
                  <span>
                    <button type="button" className="cart-product-open" aria-haspopup="dialog" onClick={() => setSelected({ item, open: true })}>
                      <strong>{item.name}</strong>
                    </button>
                    <small>{describePurchase(item)}</small>
                    {item.replacementOf && <em className="replacement-badge" title="Початковий товар був недоступний або замінений">заміна</em>}
                    <span className="replace-links">
                      {item.ingredientIds.map((ingredientId) => (
                        <Link key={ingredientId} to={planRoutes.replacement(planId, ingredientId)}>
                          {replaceLabel(item, ingredientId)}
                        </Link>
                      ))}
                    </span>
                  </span>
                  <b>{formatMoney(item.lineTotal)}<small> ({formatMoney(item.price)} за уп.)</small></b>
                </article>
              ))}
            </div>

            {missingIngredientIds.length > 0 && (
              <div className="allergen-warning" role="status">
                <strong>Немає в магазині</strong>
                <span>{missingIngredientIds.map((id) => names.get(id) ?? id).join(", ")}</span>
                <span className="replace-links">
                  {missingIngredientIds.map((id) => <Link key={id} to={planRoutes.replacement(planId, id)}>Спробувати підібрати: {names.get(id) ?? "інгредієнт"}</Link>)}
                </span>
              </div>
            )}
          </div>

          <aside className="cart-confirmation">
            <h2>Розрахунок вартості</h2>
            <PlanSummary summary={plan.summary} isComplete={isComplete} />
          </aside>
        </div>
      </section>
      <ProductCardModal
        planId={planId}
        item={selected?.item ?? null}
        open={selected?.open ?? false}
        onClose={() => setSelected((current) => (current ? { ...current, open: false } : null))}
      />
    </main>
  );
}
