import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { preferencesKey } from "../preferences/usePreferences.js";
import { createPlanFromForm } from "./createPlan.js";
import {
  deleteMealPlan,
  getDishAlternatives,
  getMealPlan,
  getProductCard,
  listMealPlans,
  replaceDish,
  replaceProduct,
  resizeMealPlan,
  type MealPlanListItem,
  type MealPlanResult,
  type PlanningProgress,
  type ResizeDirection,
} from "./mealPlanClient.js";
import { rememberCreatedPlan } from "./planSession.js";
import type { MealPlanForm } from "./types.js";

export const mealPlanKey = (id: string) => ["meal-plan", id] as const;
export const mealPlanListKey = ["meal-plans"] as const;
export const productCardKey = (planId: string, providerProductId: string) => ["meal-plan", planId, "product", providerProductId] as const;

export const dishAlternativesKey = (planId: string) => ["meal-plan", planId, "alternatives"] as const;

/**
 * One cache entry per plan: result, dish and shopping-list pages all read it, so an update shows everywhere.
 * Concurrent mutations may answer out of order, so an older snapshot never replaces a newer cached one.
 */
function storePlan(client: QueryClient, plan: MealPlanResult) {
  client.setQueryData<MealPlanResult | null>(mealPlanKey(plan.mealPlanId), (current) =>
    current && Date.parse(current.updatedAt) > Date.parse(plan.updatedAt) ? current : plan,
  );
  void client.invalidateQueries({ queryKey: mealPlanListKey });
}

/** Alternative costs depend on the plan's portion scale and products, so every plan change drops them. */
function storeChangedPlan(client: QueryClient, planId: string, plan: MealPlanResult) {
  storePlan(client, plan);
  void client.invalidateQueries({ queryKey: dishAlternativesKey(planId) });
}

/** `progress` is the backend's latest report for the running (or last failed) creation; null before it starts. */
export function useCreatePlan() {
  const client = useQueryClient();
  const [progress, setProgress] = useState<PlanningProgress | null>(null);
  const mutation = useMutation({
    mutationFn: (form: MealPlanForm) => {
      setProgress(null);
      return createPlanFromForm(form, undefined, setProgress);
    },
    onSuccess: (plan) => {
      rememberCreatedPlan(plan.mealPlanId);
      storePlan(client, plan);
      void client.invalidateQueries({ queryKey: preferencesKey });
    },
  });
  return { ...mutation, progress };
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
  onSuccess: (plan: MealPlanResult) => storeChangedPlan(client, planId, plan),
});

export const replaceMutationOptions = (client: QueryClient, planId: string, request?: Request) => ({
  mutationFn: (ingredientId: string) => replaceProduct(planId, ingredientId, request),
  onSuccess: (plan: MealPlanResult) => storeChangedPlan(client, planId, plan),
});

export function useResizePlan(planId: string) {
  const client = useQueryClient();
  return useMutation(resizeMutationOptions(client, planId));
}

export function useReplaceProduct(planId: string) {
  const client = useQueryClient();
  return useMutation(replaceMutationOptions(client, planId));
}

/** US-5.1: alternatives are read when the user asks for another dish, never in the background. */
export function useDishAlternatives(planId: string, dishId: string | null) {
  return useQuery({
    queryKey: [...dishAlternativesKey(planId), dishId ?? ""] as const,
    queryFn: () => getDishAlternatives(planId, dishId ?? ""),
    enabled: Boolean(dishId),
    staleTime: 60_000,
    retry: false,
  });
}

export const replaceDishMutationOptions = (client: QueryClient, planId: string, request?: Request) => ({
  mutationFn: ({ dishId, recipeId }: { dishId: string; recipeId: string }) => replaceDish(planId, dishId, recipeId, request),
  onSuccess: (plan: MealPlanResult) => storeChangedPlan(client, planId, plan),
});

export function useReplaceDish(planId: string) {
  const client = useQueryClient();
  return useMutation(replaceDishMutationOptions(client, planId));
}

/** Product card data is live store data: fetched when the card opens, kept fresh for a minute. */
export function useProductCard(planId: string, providerProductId: string | null) {
  return useQuery({
    queryKey: productCardKey(planId, providerProductId ?? ""),
    queryFn: () => getProductCard(planId, providerProductId ?? ""),
    enabled: Boolean(providerProductId),
    staleTime: 60_000,
    retry: false,
  });
}

/** Removes the plan from the list at once; on success every cached page of the plan is dropped too. */
export const deleteMutationOptions = (client: QueryClient, request?: Request) => ({
  mutationFn: (planId: string) => deleteMealPlan(planId, request),
  onSuccess: (_: void, planId: string) => {
    client.setQueryData<MealPlanListItem[]>(mealPlanListKey, (items) => items?.filter((item) => item.mealPlanId !== planId));
    client.removeQueries({ queryKey: mealPlanKey(planId) });
    void client.invalidateQueries({ queryKey: mealPlanListKey });
  },
});

export function useDeletePlan() {
  const client = useQueryClient();
  return useMutation(deleteMutationOptions(client));
}
