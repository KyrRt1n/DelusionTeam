import { useId, useState } from "react";

import { formatMoney } from "../../features/mealPlan/demoData.js";
import { MealPlanHttpError } from "../../features/mealPlan/mealPlanClient.js";
import { formatAppliance, formatSlot } from "../../features/mealPlan/planFormat.js";
import { useDishAlternatives, useReplaceDish } from "../../features/mealPlan/useMealPlanApi.js";
import { catalogErrorMessage } from "../../features/silpo/catalogErrors.js";
import { AppIcon } from "../ui/AppIcon.js";
import { Button } from "../ui/Button.js";

const SESSION_EXPIRED = "Сесія завершилася. Увійдіть через GitHub і спробуйте ще раз.";

export function replaceErrorMessage(error: unknown): string {
  if (error instanceof MealPlanHttpError) {
    if (error.status === 401) return SESSION_EXPIRED;
    if (error.code === "NO_MATCHING_DISHES") return "Ця страва вже не підходить під умови або товари закінчились. Оберіть іншу.";
    if (error.status === 409) return "План щойно змінився. Спробуйте ще раз.";
    const catalog = catalogErrorMessage(error.status);
    if (catalog) return catalog;
  }
  return "Не вдалося замінити страву. План не змінено.";
}

/** Loading the list changes nothing, so its failure never talks about a replacement. */
export function alternativesErrorMessage(error: unknown): string {
  if (error instanceof MealPlanHttpError) {
    if (error.status === 401) return SESSION_EXPIRED;
    const catalog = catalogErrorMessage(error.status);
    if (catalog) return catalog;
  }
  return "Не вдалося знайти інші страви. Спробуйте ще раз.";
}

/** US-5.1: «Інша страва» — up to three ready recipes that fit the conditions, with the cost at this store. */
export default function DishAlternatives({ planId, dishId, dishTitle }: { planId: string; dishId: string; dishTitle: string }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const query = useDishAlternatives(planId, open ? dishId : null);
  const replace = useReplaceDish(planId);

  return (
    <div className="dish-alternatives">
      <Button variant="text" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((current) => !current)}>
        <AppIcon name="refresh" size={16} /> {open ? "Сховати варіанти" : "Інша страва"}
      </Button>
      {open && (
        <div className="dish-alternatives-panel" id={panelId} aria-label={`Інші страви замість «${dishTitle}»`}>
          {query.isPending && <p role="status">Шукаємо страви під ваші умови й товари в магазині…</p>}
          {query.isError && <p className="field-error" role="alert">{alternativesErrorMessage(query.error)} <Button variant="text" onClick={() => void query.refetch()}>Спробувати ще раз</Button></p>}
          {query.data?.length === 0 && <p role="status">Інших страв під ці умови в цьому магазині немає. Змініть умови в налаштуваннях, щоб побачити більше варіантів.</p>}
          {query.data && query.data.length > 0 && (
            <ul>
              {query.data.map((alternative) => (
                <li key={alternative.recipeId}>
                  <div>
                    <strong>{alternative.title}</strong>
                    <small>{formatSlot(alternative.mealSlot)} · {alternative.minutes} хв · {alternative.requiredAppliances.map(formatAppliance).join(", ")}</small>
                    <small>Покупка для страви: {formatMoney(alternative.estimatedCost)}{alternative.attribution ? ` · за рецептом: ${alternative.attribution.name}` : ""}</small>
                  </div>
                  <Button
                    variant="secondary"
                    disabled={replace.isPending}
                    onClick={() => replace.mutate({ dishId, recipeId: alternative.recipeId }, { onSuccess: () => setOpen(false) })}
                  >
                    {replace.isPending && replace.variables?.recipeId === alternative.recipeId ? "Замінюємо…" : "Обрати"}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {replace.isError && <p className="field-error" role="alert">{replaceErrorMessage(replace.error)}</p>}
        </div>
      )}
    </div>
  );
}
