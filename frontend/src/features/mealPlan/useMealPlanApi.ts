import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import { preferencesKey } from "../preferences/usePreferences.js";
import { createPlanFromForm } from "./createPlan.js";
import { getMealPlan, listMealPlans, replaceProduct, resizeMealPlan, type MealPlanResult, type ResizeDirection } from "./mealPlanClient.js";
import { rememberCreatedPlan } from "./planSession.js";
import type { MealPlanForm } from "./types.js";

export const mealPlanKey = (id: string) => ["meal-plan", id] as const;
export const mealPlanListKey = ["meal-plans"] as const;

/** One cache entry per plan: result, dish and shopping-list pages all read it, so an update shows everywhere. */
function storePlan(client: QueryClient, plan: MealPlanResult) {
  client.setQueryData(mealPlanKey(plan.mealPlanId), plan);
  void client.invalidateQueries({ queryKey: mealPlanListKey });
}

export function useCreatePlan() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (form: MealPlanForm) => createPlanFromForm(form),
    onSuccess: (plan) => {
      rememberCreatedPlan(plan.mealPlanId);
      storePlan(client, plan);
      void client.invalidateQueries({ queryKey: preferencesKey });
    },
  });
}

/** Data is `null` when the plan does not exist or belongs to another user. */
export function useMealPlanResult(planId: string | undefined) {
  return useQuery({
    queryKey: mealPlanKey(planId ?? ""),
    queryFn: () => getMealPlan(planId ?? ""),
    enabled: Boolean(planId),
    retry: false,
  });
}

export function useMealPlanList() {
  return useQuery({ queryKey: mealPlanListKey, queryFn: () => listMealPlans(), retry: false });
}

type Request = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/**
 * Resize (US-5.8) and replacement (US-6.3) share one rule: the cached plan is replaced only by a complete
 * successful response; on any error the previous numbers stay on every page (AC-US-5.8-03).
 */
export const resizeMutationOptions = (client: QueryClient, planId: string, request?: Request) => ({
  mutationFn: (direction: ResizeDirection) => resizeMealPlan(planId, direction, request),
  onSuccess: (plan: MealPlanResult) => storePlan(client, plan),
});

export const replaceMutationOptions = (client: QueryClient, planId: string, request?: Request) => ({
  mutationFn: (ingredientId: string) => replaceProduct(planId, ingredientId, request),
  onSuccess: (plan: MealPlanResult) => storePlan(client, plan),
});

export function useResizePlan(planId: string) {
  const client = useQueryClient();
  return useMutation(resizeMutationOptions(client, planId));
}

export function useReplaceProduct(planId: string) {
  const client = useQueryClient();
  return useMutation(replaceMutationOptions(client, planId));
}
