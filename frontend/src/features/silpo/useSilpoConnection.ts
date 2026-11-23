import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { disconnectSilpo, getSilpoConnection, startSilpoConnect } from "./silpoClient.js";

export const silpoConnectionKey = ["silpo-connection"] as const;

export function useSilpoConnection(enabled = true) {
  return useQuery({ queryKey: silpoConnectionKey, queryFn: () => getSilpoConnection(), retry: false, enabled });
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
      // The catalog (and therefore the branch list) changes with the connection.
      void client.invalidateQueries({ queryKey: silpoConnectionKey });
      void client.invalidateQueries({ queryKey: ["branches"] });
    },
  });
}
