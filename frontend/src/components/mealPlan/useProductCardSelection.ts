import { useCallback, useState } from "react";

import type { ShoppingItem } from "../../features/mealPlan/mealPlanClient.js";

/**
 * Which shopping-list line the product card shows. The item is kept after closing so the modal can play
 * its closing animation with the same content.
 */
export function useProductCardSelection() {
  const [selected, setSelected] = useState<{ item: ShoppingItem; open: boolean } | null>(null);
  const show = useCallback((item: ShoppingItem) => setSelected({ item, open: true }), []);
  const close = useCallback(() => setSelected((current) => (current ? { ...current, open: false } : null)), []);
  return { item: selected?.item ?? null, open: selected?.open ?? false, show, close };
}
