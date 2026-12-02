import type { MealPlanResult, ResizeDirection } from "../../features/mealPlan/mealPlanClient.js";
import { describePlanUpdateError, formatPortionScale, formatServings } from "../../features/mealPlan/planFormat.js";
import { useResizePlan } from "../../features/mealPlan/useMealPlanApi.js";

export function portionButtonsState(plan: Pick<MealPlanResult, "portion">, pending: boolean) {
  return { smallerDisabled: pending || !plan.portion.canMakeSmaller, largerDisabled: pending || !plan.portion.canMakeLarger };
}

export function portionNotice(plan: Pick<MealPlanResult, "portion">, pending: boolean): string {
  if (pending) return "Перераховуємо кількості, упаковки й вартість…";
  if (!plan.portion.canMakeSmaller && plan.portion.canMakeLarger) return "Це найменша доступна порція.";
  if (!plan.portion.canMakeLarger && plan.portion.canMakeSmaller) return "Це найбільша доступна порція.";
  return "";
}

/**
 * Resizes portions for the whole plan (US-5.8). The numbers on screen come from the shared plan cache and are
 * replaced only by a complete successful response; on error the previous ones stay visible (AC-US-5.8-03).
 */
export default function PortionControls({ plan }: { plan: MealPlanResult }) {
  const resize = useResizePlan(plan.mealPlanId);
  const { smallerDisabled, largerDisabled } = portionButtonsState(plan, resize.isPending);
  const run = (direction: ResizeDirection) => resize.mutate(direction);

  return (
    <div className="portion-controls">
      <div className="portion-row" aria-busy={resize.isPending || undefined}>
        <span>
          <small>Розмір порції для всього меню</small>
          <strong>{formatPortionScale(plan.portion.scale)} · {formatServings(plan.servings)}</strong>
        </span>
        <div>
          <button type="button" disabled={smallerDisabled} onClick={() => run("smaller")} aria-label="Зменшити розмір порції на 10%">−10%</button>
          <button type="button" disabled={largerDisabled} onClick={() => run("larger")} aria-label="Збільшити розмір порції на 10%">+10%</button>
        </div>
      </div>
      {resize.isError
        ? <p className="field-error" role="alert">{describePlanUpdateError(resize.error, "resize")}</p>
        : <p className="action-notice" aria-live="polite">{portionNotice(plan, resize.isPending)}</p>}
    </div>
  );
}
