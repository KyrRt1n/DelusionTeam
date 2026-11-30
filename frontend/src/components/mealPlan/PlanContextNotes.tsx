import { formatDateTime, isPriceStale, pricesCheckedAt } from "../../features/mealPlan/planFormat.js";
import type { CatalogInfo, MealPlanResult } from "../../features/mealPlan/mealPlanClient.js";
import { isCreatedInThisSession } from "../../features/mealPlan/planSession.js";

/** Small marker shown wherever plan data comes from the mock catalog. */
export function DemoCatalogBadge({ catalog }: { catalog: CatalogInfo }) {
  return catalog.isDemoData ? <span className="plan-demo-badge">демо-дані</span> : null;
}

/**
 * Freshly created plan → "saved automatically" (AC-US-5.6-01);
 * any other plan is a snapshot with historical prices (AC-US-5.7-01).
 * For real store data the note also says when prices were read and flags them after a day.
 */
export function PlanSavedNote({ plan, now }: { plan: Pick<MealPlanResult, "mealPlanId" | "createdAt" | "updatedAt" | "catalog" | "matchedIngredients">; now?: number }) {
  const fresh = isCreatedInThisSession(plan.mealPlanId);
  const checkedAt = pricesCheckedAt(plan);
  const stale = !plan.catalog.isDemoData && isPriceStale(checkedAt, now);
  return (
    <div className={`plan-saved-note${stale ? " plan-saved-note--stale" : ""}`} role="status">
      {fresh
        ? <strong>План збережено</strong>
        : <strong>Ціни на момент збереження: {formatDateTime(checkedAt)}</strong>}
      <DemoCatalogBadge catalog={plan.catalog} />
      {fresh && !plan.catalog.isDemoData && <span>Ціни магазину на {formatDateTime(checkedAt)}.</span>}
      {stale && <span>Ціни могли змінитися. Відкрийте товар, щоб побачити поточну ціну й наявність.</span>}
    </div>
  );
}
