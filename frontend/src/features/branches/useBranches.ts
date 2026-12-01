import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { listBranches } from "./branchesClient.js";

export const branchesKey = (query: string) => ["branches", query] as const;
export const BRANCH_SEARCH_DEBOUNCE_MS = 300;

/** Returns `value` once it has stopped changing for `delayMs`. */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export function useBranches(search: string, enabled = true) {
  const query = useDebouncedValue(search.trim(), BRANCH_SEARCH_DEBOUNCE_MS);
  return useQuery({
    queryKey: branchesKey(query),
    queryFn: () => listBranches(query),
    placeholderData: keepPreviousData,
    enabled,
    retry: false,
    staleTime: 60_000,
  });
}
