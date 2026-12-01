import { useCallback, useEffect, useState } from "react";

import type { MealPlanResult } from "../../features/mealPlan/mealPlanClient.js";
import { shoppingListText } from "../../features/mealPlan/planFormat.js";
import { AppIcon } from "../ui/AppIcon.js";
import { Button } from "../ui/Button.js";

const boughtKey = (planId: string) => `cooksi:bought:${planId}`;

function readBought(planId: string): string[] {
  try {
    const raw = window.localStorage.getItem(boughtKey(planId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : [];
  } catch {
    return [];
  }
}

/** Ticks of products already bought. A per-browser convenience: it never changes the saved plan. */
export function useBoughtItems(planId: string) {
  const [bought, setBought] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => setBought(new Set(readBought(planId))), [planId]);
  const toggle = useCallback((productId: string) => {
    setBought((current) => {
      const next = new Set(current);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      try {
        window.localStorage.setItem(boughtKey(planId), JSON.stringify([...next]));
      } catch {
        // Storage can be unavailable (private mode); ticks then last for this page only.
      }
      return next;
    });
  }, [planId]);
  return { bought, toggle };
}

export function telegramShareUrl(text: string): string {
  return `https://t.me/share/url?url=${encodeURIComponent("Cooksi")}&text=${encodeURIComponent(text)}`;
}

/** Copy, share (system sheet or Telegram) and print the list (simplified US-6.5). */
export default function ShoppingListExport({ plan }: { plan: MealPlanResult }) {
  const [status, setStatus] = useState("");
  const text = shoppingListText(plan);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Список скопійовано");
    } catch {
      setStatus("Не вдалося скопіювати. Виділіть список вручну або скористайтеся друком.");
    }
  };

  const share = async () => {
    if (!canShare) return;
    try {
      await navigator.share({ title: "Список покупок Cooksi", text });
    } catch {
      // The user closed the share sheet: nothing to report.
    }
  };

  return (
    <div className="shopping-export" role="group" aria-label="Експорт списку покупок">
      <Button variant="secondary" onClick={() => void copy()}><AppIcon name="receipt" size={17} /> Скопіювати</Button>
      {canShare
        ? <Button variant="secondary" onClick={() => void share()}><AppIcon name="arrow-right" size={17} /> Поділитися</Button>
        : <a className="secondary-button" href={telegramShareUrl(text)} target="_blank" rel="noreferrer noopener"><AppIcon name="arrow-right" size={17} /> У Telegram</a>}
      <Button variant="secondary" onClick={() => window.print()}><AppIcon name="save" size={17} /> Друкувати</Button>
      <span className="shopping-export-status" role="status">{status}</span>
    </div>
  );
}
