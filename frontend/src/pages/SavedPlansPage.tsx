import { useState } from "react";

import { planRoutes, routes } from "../app/routes.js";
import { AppIcon } from "../components/ui/AppIcon.js";
import { Button, ButtonLink } from "../components/ui/Button.js";
import ConfirmationModal from "../components/ui/ConfirmationModal.js";
import { formatMoney } from "../features/mealPlan/demoData.js";
import { MealPlanHttpError, type MealPlanListItem } from "../features/mealPlan/mealPlanClient.js";
import { useMealPlan } from "../features/mealPlan/MealPlanProvider.js";
import { formatDateTime, formatPortionScale, isPriceStale, pricesCheckedAt } from "../features/mealPlan/planFormat.js";
import { forgetCreatedPlan } from "../features/mealPlan/planSession.js";
import { useDeletePlan, useMealPlanList, useMealPlanResult } from "../features/mealPlan/useMealPlanApi.js";

export type SavedPlansView = "loading" | "unauthorized" | "error" | "empty" | "list";

export function savedPlansView(query: { isPending: boolean; isError: boolean; error: unknown; data: MealPlanListItem[] | undefined }): SavedPlansView {
  if (query.isPending) return "loading";
  if (query.isError) return query.error instanceof MealPlanHttpError && query.error.status === 401 ? "unauthorized" : "error";
  return (query.data?.length ?? 0) === 0 ? "empty" : "list";
}

/** "Сніданок · Обід" for the confirmation text; a plan without dishes gets a neutral name. */
export const planTitle = (plan: Pick<MealPlanListItem, "dishTitles">): string => plan.dishTitles.join(" · ") || "План без страв";

export function SavedPlanListDetails({ planId }: { planId: string }) {
  const query = useMealPlanResult(planId);
  if (query.isPending) return <p role="status">Завантажуємо дані списку…</p>;
  if (query.isError) {
    return <p role="alert">Дані списку недоступні. <Button variant="text" onClick={() => void query.refetch()}>Спробувати ще раз</Button></p>;
  }
  const plan = query.data;
  if (!plan) return <p>План недоступний.</p>;

  const { isComplete, missingIngredientIds } = plan.shoppingList;
  const missingCount = missingIngredientIds.length;
  const checkedAt = plan.catalog.isDemoData ? null : pricesCheckedAt(plan);
  const remaining = plan.summary.budget - plan.summary.totalPrice;
  return (
    <div className="saved-plan-details-body">
      <p>{isComplete ? "Усі товари підібрано." : `Список неповний. Бракує позицій: ${missingCount}.`}</p>
      {isComplete && remaining >= 0 && <p>Залишок бюджету {formatMoney(remaining)}.</p>}
      {checkedAt && <p>Найдавніша перевірка цін · <time dateTime={checkedAt}>{formatDateTime(checkedAt)}</time>.{isPriceStale(checkedAt) && " Ціни могли змінитися."}</p>}
    </div>
  );
}

function SavedPlanCard({ plan, deleting, onDelete }: { plan: MealPlanListItem; deleting: boolean; onDelete: () => void }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const difference = plan.budget - plan.totalPrice;
  return (
    <article className="saved-plan-card saved-plan-card--real">
      <div className="saved-plan-copy">
        <small>Збережено {formatDateTime(plan.createdAt)}</small>
        <h2>{planTitle(plan)}</h2>
        <div className="detail-badges">
          {plan.status === "over_budget" && <span className="badge-danger">Перевищує бюджет</span>}
          {plan.catalog.isDemoData && <span>демо-дані</span>}
          {Math.abs(plan.portionScale - 1) > 1e-9 && <span>порція {formatPortionScale(plan.portionScale)}</span>}
        </div>
        <div className="plan-meta"><span><AppIcon name="servings" /> {plan.servings} порції</span><span><AppIcon name="wallet" /> бюджет {formatMoney(plan.budget)}</span></div>
        <div className="saved-plan-footer">
          <span>
            <small>Вартість підібраних товарів</small>
            <strong>{formatMoney(plan.totalPrice)}</strong>
            {difference < 0 && <small>більше за бюджет на {formatMoney(-difference)}</small>}
          </span>
          <span className="saved-plan-actions">
            <Button
              variant="text"
              className="saved-plan-delete"
              aria-label={`Видалити план «${planTitle(plan)}»`}
              title="Видалити план"
              disabled={deleting}
              onClick={onDelete}
            >
              <AppIcon name="trash" size={18} />
            </Button>
            <ButtonLink variant="secondary" to={planRoutes.result(plan.mealPlanId)} onClick={() => forgetCreatedPlan(plan.mealPlanId)}>Відкрити план <AppIcon name="arrow-right" size={17} /></ButtonLink>
          </span>
        </div>
        <details className="saved-plan-details" onToggle={(event) => setDetailsOpen(event.currentTarget.open)}>
          <summary>Стан списку й ціни</summary>
          {detailsOpen && <SavedPlanListDetails planId={plan.mealPlanId} />}
        </details>
      </div>
    </article>
  );
}

export default function SavedPlansPage() {
  const { startNewPlan } = useMealPlan();
  const query = useMealPlanList();
  const view = savedPlansView(query);
  const deletion = useDeletePlan();
  // Kept after confirming so the dialog text stays put while its closing animation runs.
  const [pending, setPending] = useState<{ plan: MealPlanListItem; open: boolean } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const confirmDelete = () => {
    if (!pending) return;
    const { plan } = pending;
    setPending({ plan, open: false });
    setDeleteError(null);
    deletion.mutate(plan.mealPlanId, {
      onError: (error) =>
        setDeleteError(
          error instanceof MealPlanHttpError && error.status === 401
            ? "Сесія завершилася. Увійдіть знову, щоб видалити план."
            : `Не вдалося видалити план «${planTitle(plan)}». Спробуйте ще раз.`,
        ),
    });
  };

  return (
    <main className="secondary-page plans-page" id="top">
      <div className="secondary-heading-row">
        <div>
          <h1>Мої плани</h1>
        </div>
        <ButtonLink to={routes.store} onClick={startNewPlan}><AppIcon name="plus" /> Створити новий план</ButtonLink>
      </div>

      {view === "loading" && <div className="info-callout" role="status">Завантажуємо збережені плани…</div>}

      {view === "unauthorized" && (
        <section className="plans-empty" aria-labelledby="plans-auth-title">
          <AppIcon name="user" />
          <h2 id="plans-auth-title">Потрібен вхід</h2>
          <a className="auth-login-button" href="/api/auth/github">Увійти через GitHub</a>
        </section>
      )}

      {view === "error" && (
        <section className="plans-empty" aria-labelledby="plans-error-title">
          <AppIcon name="warning" />
          <h2 id="plans-error-title">Не вдалося завантажити плани</h2>
          <p>Перевірте з'єднання й спробуйте ще раз.</p>
          <Button onClick={() => void query.refetch()}><AppIcon name="refresh" /> Спробувати ще раз</Button>
        </section>
      )}

      {view === "empty" && (
        <section className="plans-empty" aria-labelledby="empty-plans-title">
          <AppIcon name="plans" />
          <h2 id="empty-plans-title">Збережених планів ще немає</h2>
          <ButtonLink to={routes.store} onClick={startNewPlan}>Підібрати страви</ButtonLink>
        </section>
      )}

      {deleteError && <div className="allergen-warning" role="alert">{deleteError}</div>}

      {view === "list" && (
        <section className="saved-plan-grid" aria-label="Збережені плани">
          {(query.data ?? []).map((plan) => (
            <SavedPlanCard
              plan={plan}
              key={plan.mealPlanId}
              deleting={deletion.isPending && deletion.variables === plan.mealPlanId}
              onDelete={() => setPending({ plan, open: true })}
            />
          ))}
        </section>
      )}

      <ConfirmationModal
        open={pending?.open ?? false}
        titleId="delete-plan-title"
        icon={<AppIcon name="trash" />}
        title="Видалити план?"
        description={pending ? `План «${planTitle(pending.plan)}» зі списком покупок буде видалено назавжди. Цю дію не можна скасувати.` : ""}
        confirmLabel="Видалити"
        confirmVariant="danger"
        confirmClassName="solid"
        onCancel={() => setPending((current) => (current ? { ...current, open: false } : null))}
        onConfirm={confirmDelete}
      />
    </main>
  );
}
