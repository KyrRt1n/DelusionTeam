import { useQueryClient } from "@tanstack/react-query";

import type { BranchList } from "../../features/branches/branchesClient.js";
import { useBranches } from "../../features/branches/useBranches.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import { formatDateTime, isPriceStale, pricesCheckedAt } from "../../features/mealPlan/planFormat.js";
import type { CatalogInfo, MealPlanResult } from "../../features/mealPlan/mealPlanClient.js";
import { isCreatedInThisSession } from "../../features/mealPlan/planSession.js";
import { useProductCard } from "../../features/mealPlan/useMealPlanApi.js";
import { useSilpoConnection } from "../../features/silpo/useSilpoConnection.js";
import { AppIcon } from "../ui/AppIcon.js";

/** Small marker shown wherever plan data comes from the mock catalog. */
export function DemoCatalogBadge({ catalog }: { catalog: CatalogInfo }) {
  return catalog.isDemoData ? <span className="plan-demo-badge">демо-дані</span> : null;
}

/**
 * Freshly created plan → "saved automatically" (AC-US-5.6-01);
 * any other plan is a snapshot with historical prices (AC-US-5.7-01).
 * For real store data the note also says when prices were read and flags them after a day.
 */
export function PlanSavedNote({ plan, now }: { plan: Pick<MealPlanResult, "mealPlanId" | "catalog" | "matchedIngredients">; now?: number }) {
  const fresh = isCreatedInThisSession(plan.mealPlanId);
  const checkedAt = pricesCheckedAt(plan);
  const stale = !plan.catalog.isDemoData && checkedAt !== null && isPriceStale(checkedAt, now);
  return (
    <div className={`plan-saved-note${stale ? " plan-saved-note--stale" : ""}`} role="status">
      {fresh
        ? <strong>План збережено</strong>
        : <strong>Збережені ціни плану</strong>}
      <DemoCatalogBadge catalog={plan.catalog} />
      {!plan.catalog.isDemoData && checkedAt && <span>Найдавніша перевірка цін · <time dateTime={checkedAt}>{formatDateTime(checkedAt)}</time></span>}
      {stale && <span>Ціни могли змінитися. Поточну ціну й наявність можна перевірити в картці товару.</span>}
    </div>
  );
}

export function PlanStoreNote({ plan }: { plan: MealPlanResult }) {
  const { form } = useMealPlan();
  const client = useQueryClient();
  const connection = useSilpoConnection(false);
  const draftName = form.storeId === plan.branchId && form.storeProvider === plan.catalog.provider ? form.storeName : null;
  const cachedBranch = client.getQueriesData<BranchList>({ queryKey: ["branches"] })
    .flatMap(([, data]) => data?.provider === plan.catalog.provider ? data.branches : [])
    .find((branch) => branch.branchId === plan.branchId);
  const knownName = draftName || cachedBranch?.displayName;
  // Older plans store the branch ID only. One product card can recover its name.
  const canLookUp = !knownName && plan.branchId !== null;
  const lookupProduct = canLookUp && plan.catalog.provider === "silpo" && connection.data?.connected === true;
  const lookupMockBranch = canLookUp && plan.catalog.provider === "mock" && connection.data?.connected === false;
  const card = useProductCard(plan.mealPlanId, lookupProduct ? plan.shoppingList.items[0]?.providerProductId ?? null : null);
  const cardName = card.data?.branch?.branchId === plan.branchId ? card.data.branch.displayName : null;
  const mockBranches = useBranches("", lookupMockBranch);
  const mockBranchName = mockBranches.data?.provider === "mock" ? mockBranches.data.branches.find((branch) => branch.branchId === plan.branchId)?.displayName : null;
  const branchName = knownName || cardName || mockBranchName;
  const checking = !branchName && (card.isFetching || mockBranches.isFetching);
  const label = branchName || (checking ? "Уточнюємо адресу магазину…" : plan.branchId ? "Адреса магазину недоступна" : "Адресу магазину не збережено");

  return (
    <p className="plan-store-note">
      <AppIcon name="pin" size={18} /> <span><strong>{label}</strong>{plan.catalog.provider === "silpo" && <small>Самовивіз · каталог «Сільпо»</small>}</span>
    </p>
  );
}
