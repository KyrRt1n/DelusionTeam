import { useState } from "react";
import { useParams } from "react-router-dom";

import { planRoutes } from "../../app/routes.js";
import { DemoCatalogBadge } from "../../components/mealPlan/PlanContextNotes.js";
import { PlanMessage, planQueryMessage } from "../../components/mealPlan/PlanMessage.js";
import PlanSummary from "../../components/mealPlan/PlanSummary.js";
import ProductCardModal from "../../components/mealPlan/ProductCardModal.js";
import PlanProductPhoto from "../../components/mealPlan/PlanProductPhoto.js";
import ProductPhoto from "../../components/mealPlan/ProductPhoto.js";
import { useProductCardSelection } from "../../components/mealPlan/useProductCardSelection.js";
import { AppIcon } from "../../components/ui/AppIcon.js";
import { Button, ButtonLink } from "../../components/ui/Button.js";
import { formatMoney } from "../../features/mealPlan/demoData.js";
import { MealPlanHttpError, type MealPlanResult } from "../../features/mealPlan/mealPlanClient.js";
import { describePlanUpdateError, describePurchase, formatAllergen, formatAmount } from "../../features/mealPlan/planFormat.js";
import { useReplaceProduct, useMealPlanResult } from "../../features/mealPlan/useMealPlanApi.js";
import { silpoSettingsPath } from "../../features/silpo/catalogStatus.js";
import { useNeedsSilpoReconnect } from "../../features/silpo/useSilpoConnection.js";

type ProductSnapshot = { name: string; providerProductId: string; imageUrl: string | null; totalPrice: number } | null;

/** Everything the replacement screen needs about one ingredient of the plan, or null when it is not in the plan. */
export function replacementContext(plan: MealPlanResult, ingredientId: string) {
  const dish = plan.dishes.find((candidate) => candidate.ingredients.some((item) => item.ingredientId === ingredientId));
  const ingredient = dish?.ingredients.find((item) => item.ingredientId === ingredientId);
  const matched = plan.matchedIngredients.find((item) => item.ingredientId === ingredientId);
  if (!dish || !ingredient || !matched) return null;
  const item = matched.match ? plan.shoppingList.items.find((candidate) => candidate.providerProductId === matched.match?.providerProductId) ?? null : null;
  return { dish, ingredient, matched, item };
}

export default function PlanReplacementPage() {
  const { planId, ingredientId } = useParams();
  const query = useMealPlanResult(planId);
  const replace = useReplaceProduct(planId ?? "");
  const needsReconnect = useNeedsSilpoReconnect(replace.error, query.data?.catalog);
  const [previous, setPrevious] = useState<ProductSnapshot>(null);
  const card = useProductCardSelection();
  const message = planQueryMessage(query);
  if (message || !query.data || !planId || !ingredientId) return message;

  const plan = query.data;
  const context = replacementContext(plan, ingredientId);
  if (!context) return <PlanMessage title="Інгредієнт не знайдено" text="У цьому плані немає такого інгредієнта." />;
  const { dish, ingredient, matched, item } = context;
  const succeeded = replace.isSuccess && previous !== null;
  const changed = succeeded && previous.providerProductId !== (matched.match?.providerProductId ?? "");
  const noAlternative = (succeeded && !changed)
    || (replace.error instanceof MealPlanHttpError && replace.error.code === "PRODUCT_NOT_FOUND");

  const start = () => {
    setPrevious({
      name: matched.match?.name ?? "товар не підібрано",
      providerProductId: matched.match?.providerProductId ?? "",
      imageUrl: item?.imageUrl ?? null,
      totalPrice: plan.summary.totalPrice,
    });
    replace.mutate(ingredientId);
  };

  return (
    <main className="completion-flow-root" id="top">
      <section className="replacement-screen" aria-labelledby="replacement-title">
        <div className="replacement-panel">
          <ButtonLink variant="text" className="completion-back" to={planRoutes.shoppingList(planId)}><AppIcon name="arrow-left" /> До списку покупок</ButtonLink>
          <p className="eyebrow">Заміна товару</p>
          <h1 id="replacement-title">{changed ? "Товар замінено" : "Підібрати заміну"}</h1>
          <p className="completion-lead">
            Страва: {dish.title}
            <br />
            Інгредієнт: <strong>{ingredient.canonicalName}</strong> · потрібно {formatAmount(ingredient.amount, ingredient.unit)}
          </p>
          <DemoCatalogBadge catalog={plan.catalog} />

          {changed && (
            <article className="current-product current-product--previous">
              <ProductPhoto className="current-product-photo" key={previous.imageUrl ?? "none"} src={previous.imageUrl} name={previous.name} />
              <span>
                <small>Було</small>
                <strong>{previous.name}</strong>
              </span>
            </article>
          )}

          <article className="current-product">
            {item
              ? <PlanProductPhoto className="current-product-photo" planId={planId} catalog={plan.catalog} item={item} />
              : <ProductPhoto className="current-product-photo" src={null} name={ingredient.canonicalName} />}
            <span>
              <small>{changed ? "Новий товар" : "Поточний товар"}</small>
              {item
                ? <button type="button" className="cart-product-open" aria-haspopup="dialog" onClick={() => card.show(item)}><strong>{item.name}</strong></button>
                : <strong>{matched.match?.name ?? "Товар не підібрано"}</strong>}
              {item && <p>{describePurchase(item)} · {formatMoney(item.lineTotal)} ({formatMoney(item.price)} за уп.)</p>}
              {!matched.match && <p>Для цього інгредієнта ще не підібрано товар.</p>}
            </span>
            {matched.replacementOf && <em className="replacement-badge">заміна</em>}
          </article>

          {changed && previous && (
            <div className="success-banner" role="status">
              Замість «{previous.name}» тепер «{matched.match?.name ?? "—"}». Сума товарів: {formatMoney(previous.totalPrice)} → {formatMoney(plan.summary.totalPrice)}.
            </div>
          )}

          <p className="field-help">
            Заміна перевіряється на {plan.allergens.length > 0 ? `ваші алергени (${plan.allergens.map(formatAllergen).join(", ")})` : "алергени"} і небажані продукти.
          </p>
          <p className="field-help">Якщо знайдемо інший товар, одразу оновимо збережений план.</p>

          {noAlternative && <p className="info-callout" role="status">Іншої заміни не знайдено.</p>}
          {needsReconnect && <p className="info-callout" role="status">Відновіть підключення до «Сільпо», щоб підібрати заміну для цього плану.</p>}
          {replace.isError && !noAlternative && !needsReconnect && <div className="field-error" role="alert">{describePlanUpdateError(replace.error, "replace")}</div>}

          {changed && (
            <section className="content-card">
              <h2>Оновлений підсумок</h2>
              <PlanSummary summary={plan.summary} isComplete={plan.shoppingList.isComplete} missingCount={plan.shoppingList.missingIngredientIds.length} />
            </section>
          )}

          <div className="replacement-actions">
            <ButtonLink variant="text" className="is-block" to={planRoutes.dish(planId, dish.dishId)}>До страви</ButtonLink>
            {needsReconnect
              ? <ButtonLink to={silpoSettingsPath}>Перепідключити Сільпо</ButtonLink>
              : <Button disabled={replace.isPending} onClick={start}>
                  <AppIcon name="refresh" /> {replace.isPending ? "Підбираємо…" : item ? "Підібрати й замінити" : "Підібрати й додати до плану"}
                </Button>}
          </div>
        </div>
      </section>
      <ProductCardModal planId={planId} catalog={plan.catalog} item={card.item} open={card.open} onClose={card.close} />
    </main>
  );
}
