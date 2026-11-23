import { formatDateTime } from "../../features/mealPlan/planFormat.js";
import type { CatalogInfo, MealPlanResult } from "../../features/mealPlan/mealPlanClient.js";
import { isCreatedInThisSession } from "../../features/mealPlan/planSession.js";

/** Small marker shown wherever plan data comes from the mock catalog. */
export function DemoCatalogBadge({ catalog }: { catalog: CatalogInfo }) {
  return catalog.isDemoData ? <span className="plan-demo-badge">демо-дані каталогу</span> : null;
}

/**
 * Freshly created plan → "saved automatically" (AC-US-5.6-01);
 * any other plan is a snapshot with historical prices (AC-US-5.7-01).
 */
export function PlanSavedNote({ plan }: { plan: Pick<MealPlanResult, "mealPlanId" | "createdAt" | "updatedAt" | "catalog"> }) {
  const fresh = isCreatedInThisSession(plan.mealPlanId);
  return (
    <div className="plan-saved-note" role="status">
      {fresh
        ? <><strong>План збережено автоматично</strong><span>Його можна знову відкрити в розділі «Мої плани».</span></>
        : <><strong>Ціни та наявність — на момент збереження {formatDateTime(plan.updatedAt)}</strong><span>Це збережений план; актуальні ціни й наявність у магазині можуть відрізнятися.</span></>}
      <DemoCatalogBadge catalog={plan.catalog} />
    </div>
  );
}
