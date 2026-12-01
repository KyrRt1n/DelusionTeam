import { useEffect } from "react";

import { useMealPlan } from "../mealPlan/MealPlanProvider.js";
import { useSilpoConnection } from "./useSilpoConnection.js";

/**
 * Keeps the planning draft in step with the user's catalog: plans use Silpo while the account is linked and
 * the mock catalog otherwise. Only observes the cached status (the header fetches it for signed-in users).
 */
export default function CatalogProviderSync() {
  const { syncCatalogProvider } = useMealPlan();
  const status = useSilpoConnection(false);
  const provider = status.data ? (status.data.connected ? "silpo" : "mock") : null;
  useEffect(() => {
    if (provider) syncCatalogProvider(provider);
  }, [provider, syncCatalogProvider]);
  return null;
}
