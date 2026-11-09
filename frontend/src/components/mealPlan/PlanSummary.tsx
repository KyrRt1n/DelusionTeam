import { formatMoney } from "../../features/mealPlan/demoData.js";
import type { PlanSummaryData } from "../../features/mealPlan/mealPlanClient.js";
import BudgetMeter from "./BudgetMeter.js";

/** Totals computed by the backend (whole packages); the UI only displays them. */
export default function PlanSummary({ summary, isComplete }: { summary: PlanSummaryData; isComplete: boolean }) {
  const remaining = Math.abs(summary.budget - summary.totalPrice);
  return (
    <>
      <BudgetMeter budget={summary.budget} total={summary.totalPrice} />
      <dl className="price-summary">
        <div><dt>{isComplete ? "Товари" : "Знайдені товари"}</dt><dd>{formatMoney(summary.totalPrice)}</dd></div>
        <div><dt>Бюджет</dt><dd>{formatMoney(summary.budget)}</dd></div>
        <div className="price-summary-total"><dt>{summary.isOverBudget ? "Перевищення" : "Залишок"}</dt><dd>{formatMoney(remaining)}</dd></div>
      </dl>
      {summary.isOverBudget && (
        <div className="allergen-warning" role="status">
          <strong>Набір перевищує бюджет на {formatMoney(summary.overBudgetBy)}</strong>
          <span>Одну спробу здешевлення вже виконано, другої автоматичної не буде. Збільште бюджет або змініть умови.</span>
        </div>
      )}
      {!isComplete && (
        <div className="allergen-warning" role="status">
          <strong>Список неповний</strong>
          <span>Для частини інгредієнтів немає товару в магазині, тому сума не є повним чеком.</span>
        </div>
      )}
    </>
  );
}
