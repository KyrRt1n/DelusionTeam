import { useQuery, useQueryClient } from "@tanstack/react-query";

import { getPreferences, PreferencesHttpError, savePreferences, type ProfileUpdate } from "./preferencesClient.js";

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
