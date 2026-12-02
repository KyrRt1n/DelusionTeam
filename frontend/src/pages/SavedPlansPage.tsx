import { useState } from "react";

import { planRoutes, routes } from "../app/routes.js";
import { AppIcon } from "../components/ui/AppIcon.js";
import { Button, ButtonLink } from "../components/ui/Button.js";
import ConfirmationModal from "../components/ui/ConfirmationModal.js";
import { formatMoney } from "../features/mealPlan/demoData.js";
import { MealPlanHttpError, type MealPlanListItem } from "../features/mealPlan/mealPlanClient.js";
import { useMealPlan } from "../features/mealPlan/MealPlanProvider.js";
import { formatDateTime, formatPortionScale, formatServings, isPriceStale } from "../features/mealPlan/planFormat.js";
import { forgetCreatedPlan } from "../features/mealPlan/planSession.js";
import { useDeletePlan, useMealPlanList } from "../features/mealPlan/useMealPlanApi.js";
import SignInButtons from "../components/auth/SignInButtons.js";

export type SavedPlansView = "loading" | "unauthorized" | "error" | "empty" | "list";

export function savedPlansView(query: { isPending: boolean; isError: boolean; error: unknown; data: MealPlanListItem[] | undefined }): SavedPlansView {
  if (query.isPending) return "loading";
  if (query.isError && query.error instanceof MealPlanHttpError && query.error.status === 401) return "unauthorized";
  // A failed background refetch keeps the list that is already loaded on screen.
  if (query.data === undefined) return query.isError ? "error" : "empty";
  return query.data.length === 0 ? "empty" : "list";
}

/**
 * Store prices are read when the plan is created; a resize bumps updatedAt without re-reading them,
 * and a replacement re-reads only its own product, so createdAt is the date of the oldest prices.
 */
export const savedPlanPricesDate = (plan: Pick<MealPlanListItem, "createdAt">): string => plan.createdAt;

/** Tooltip of the "ціни могли змінитися" badge, or null when the badge is hidden (demo data or fresh prices). */
export function savedPlanStalePricesTitle(
  plan: Pick<MealPlanListItem, "createdAt" | "catalog">,
  now: number = Date.now(),
): string | null {
  const pricesDate = savedPlanPricesDate(plan);
  if (plan.catalog.isDemoData || !isPriceStale(pricesDate, now)) return null;
  return `Ціни на ${formatDateTime(pricesDate)}`;
}

/**
 * The list item has no completeness flag, so the card never claims a remainder: for a plan with
 * unmatched ingredients the real cost is unknown (the plan pages hide the remainder then too).
 */
export function savedPlanTotalNote(plan: Pick<MealPlanListItem, "budget" | "totalPrice">): string | null {
  const overBy = plan.totalPrice - plan.budget;
  return overBy > 0 ? `більше за бюджет на ${formatMoney(overBy)}` : null;
}

/** "Сніданок · Обід" for the confirmation text; a plan without dishes gets a neutral name. */
export const planTitle = (plan: Pick<MealPlanListItem, "dishTitles">): string => plan.dishTitles.join(" · ") || "План без страв";

function SavedPlanCard({ plan, deleting, onDelete }: { plan: MealPlanListItem; deleting: boolean; onDelete: () => void }) {
  const totalNote = savedPlanTotalNote(plan);
  const stalePricesTitle = savedPlanStalePricesTitle(plan);
  return (
    <article className="saved-plan-card saved-plan-card--real">
      <div className="saved-plan-copy">
        <small>Збережено {formatDateTime(plan.createdAt)}</small>
        <h2>{planTitle(plan)}</h2>
        <div className="detail-badges">
          {plan.status === "over_budget" && <span className="badge-danger">Перевищує бюджет</span>}
          {plan.catalog.isDemoData && <span>демо-дані</span>}
          {stalePricesTitle !== null && <span title={stalePricesTitle}>ціни могли змінитися</span>}
          {Math.abs(plan.portionScale - 1) > 1e-9 && <span>порція {formatPortionScale(plan.portionScale)}</span>}
        </div>
        <div className="plan-meta"><span><AppIcon name="servings" /> {formatServings(plan.servings)}</span><span><AppIcon name="wallet" /> бюджет {formatMoney(plan.budget)}</span></div>
        <div className="saved-plan-footer">
          <span>
            <small>Сума знайдених товарів</small>
            <strong>{formatMoney(plan.totalPrice)}</strong>
            {totalNote && <small>{totalNote}</small>}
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
        <h1>Мої плани</h1>
        {view !== "unauthorized" && <ButtonLink to={routes.store} onClick={startNewPlan}><AppIcon name="plus" /> Створити новий план</ButtonLink>}
      </div>

      {view === "loading" && <div className="info-callout" role="status">Завантажуємо збережені плани…</div>}

      {view === "unauthorized" && (
        <section className="plans-empty" aria-labelledby="plans-auth-title">
          <AppIcon name="user" />
          <h2 id="plans-auth-title">Потрібен вхід</h2>
          <p>Увійдіть через GitHub, щоб бачити збережені плани й списки покупок.</p>
          <SignInButtons className="primary-button" withIcon />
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
          <p>Після підбору страв план зі списком покупок збережеться тут автоматично.</p>
          <ButtonLink to={routes.store} onClick={startNewPlan}>Підібрати страви</ButtonLink>
        </section>
      )}

      {deleteError && <div className="page-error" role="alert"><AppIcon name="warning" size={18} /> <span>{deleteError}</span></div>}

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
