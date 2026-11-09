import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { preferencesKey } from "../preferences/usePreferences.js";
import { createPlanFromForm } from "./createPlan.js";
import { getMealPlan } from "./mealPlanClient.js";
import type { MealPlanForm } from "./types.js";

export const mealPlanKey = (id: string) => ["meal-plan", id] as const;

export function useCreatePlan() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (form: MealPlanForm) => createPlanFromForm(form),
    onSuccess: (plan) => {
      client.setQueryData(mealPlanKey(plan.mealPlanId), plan);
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
