import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";

import { useDebouncedValue } from "../branches/useBranches.js";

import { getNutritionTarget, getPreferences, PreferencesHttpError, savePreferences, type ProfileUpdate } from "./preferencesClient.js";

export const preferencesKey = ["preferences"] as const;

export function usePreferences() {
  return useQuery({ queryKey: preferencesKey, queryFn: () => getPreferences(), retry: false });
}

export function useSavePreferences() {
  const client = useQueryClient();
  return async (profile: ProfileUpdate) => {
    try {
      const saved = await savePreferences(profile);
      client.setQueryData(preferencesKey, { status: "ready", profile: saved });
      return saved;
    } catch (error) {
      if (error instanceof PreferencesHttpError && error.status === 401) {
        client.setQueryData(preferencesKey, { status: "unauthorized" });
      }
      throw error;
    }
  };
}

/**
 * Live daily target for the profile draft (US-3.3b): asked from the backend after typing pauses, only for a draft
 * that passes the profile's own validation (`enabled`). The last numbers stay visible while the next ones load.
 */
export function useNutritionTarget(profile: ProfileUpdate, enabled: boolean) {
  const draft = useDebouncedValue(profile, 400);
  return useQuery({
    queryKey: ["nutrition-target", draft] as const,
    queryFn: () => getNutritionTarget(draft),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    retry: false,
  });
}
