import { formatMoney } from "../../features/mealPlan/demoData.js";
import type { PlanSummaryData } from "../../features/mealPlan/mealPlanClient.js";
import { AppIcon } from "../ui/AppIcon.js";
import BudgetMeter from "./BudgetMeter.js";

/** Totals computed by the backend (whole packages); the UI only displays them. */
export default function PlanSummary({ summary, isComplete, missingCount }: { summary: PlanSummaryData; isComplete: boolean; missingCount: number }) {
  // Remaining budget is only meaningful for a complete list within budget.
  const showRemaining = isComplete && !summary.isOverBudget;
  return (
    <>
      {isComplete && <BudgetMeter budget={summary.budget} total={summary.totalPrice} />}
      <dl className="price-summary">
        <div><dt>{isComplete ? "Вартість покупок" : "Знайдені товари"}</dt><dd>{formatMoney(summary.totalPrice)}</dd></div>
        <div><dt>Бюджет</dt><dd>{formatMoney(summary.budget)}</dd></div>
        {showRemaining && (
          <div className="price-summary-total"><dt>Залишок</dt><dd>{formatMoney(summary.budget - summary.totalPrice)}</dd></div>
        )}
      </dl>
      {summary.isOverBudget && (
        <div className="plan-budget-warning" role="status">
          <AppIcon name="warning" size={17} />
          <span>{isComplete ? "Набір перевищує бюджет на" : "Знайдені товари вже перевищують бюджет на"} {formatMoney(summary.overBudgetBy)}</span>
        </div>
      )}
      {!isComplete && (
        <div className="plan-budget-warning" role="status">
          <AppIcon name="info" size={17} />
          <span><strong>Список неповний.</strong> Не підібрано позицій: {missingCount}.</span>
        </div>
      )}
    </>
  );
}
