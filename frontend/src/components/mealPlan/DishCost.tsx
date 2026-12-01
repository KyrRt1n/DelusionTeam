import { formatMoney } from "../../features/mealPlan/demoData.js";
import type { MealPlanResult } from "../../features/mealPlan/mealPlanClient.js";
import { dishPurchaseCost } from "../../features/mealPlan/planFormat.js";

/** Whole-package cost of one dish (US-5.2); an incomplete match is named, not passed off as the full price. */
export default function DishCost({ plan, dishId, className = "dish-cost" }: { plan: MealPlanResult; dishId: string; className?: string }) {
  const { total, missingCount } = dishPurchaseCost(plan, dishId);
  return (
    <p className={className}>
      {missingCount > 0
        ? <>Знайдені товари для страви: <strong>{formatMoney(total)}</strong> · не підібрано: {missingCount}</>
        : <>Покупка для страви: <strong>{formatMoney(total)}</strong> цілими упаковками</>}
    </p>
  );
}
