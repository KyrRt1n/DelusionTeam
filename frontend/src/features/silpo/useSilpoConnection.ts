import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { MealPlanHttpError, type CatalogInfo } from "../mealPlan/mealPlanClient.js";
import { needsSilpoReconnect } from "./catalogErrors.js";
import { rememberSilpoConnected, wasSilpoConnected } from "./connectionMemory.js";

import { disconnectSilpo, getSilpoConnection, startSilpoConnect } from "./silpoClient.js";

export const silpoConnectionKey = ["silpo-connection"] as const;

export function useSilpoConnection(enabled = true) {
  const query = useQuery({ queryKey: silpoConnectionKey, queryFn: () => getSilpoConnection(), retry: false, enabled });
  const connected = query.data?.connected === true;
  useEffect(() => {
    if (connected) rememberSilpoConnected(true);
  }, [connected]);
  // Read on every render: the flag is set by the effect above and cleared by a deliberate disconnect.
  return { ...query, wasConnected: connected || wasSilpoConnected() };
}

/** A 424 can also mean an upstream outage. Check the connection before asking the user to reconnect. */
export function useNeedsSilpoReconnect(error: unknown, catalog: CatalogInfo | undefined): boolean {
  const shouldCheck = error instanceof MealPlanHttpError && error.status === 424 && catalog?.provider === "silpo";
  const connection = useSilpoConnection(false);
  const refetch = connection.refetch;
  useEffect(() => {
    if (shouldCheck) void refetch();
  }, [error, shouldCheck, refetch]);
  return !connection.isError && needsSilpoReconnect(error, catalog, connection.data);
}

/** Asks the backend for the authorize URL and leaves the app for the Silpo sign-in page. */
export function useConnectSilpo(navigateTo: (url: string) => void = (url) => window.location.assign(url)) {
  return useMutation({ mutationFn: () => startSilpoConnect(), onSuccess: (url) => navigateTo(url) });
}

export function useDisconnectSilpo() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => disconnectSilpo(),
    onSuccess: () => {
      rememberSilpoConnected(false);
      // The catalog (and therefore the branch list) changes with the connection.
      void client.invalidateQueries({ queryKey: silpoConnectionKey });
      void client.invalidateQueries({ queryKey: ["branches"] });
    },
  });
}
