import BudgetMeter from "./BudgetMeter.js";
import { formatMoney } from "../../features/mealPlan/demoData.js";

export default function BudgetSummary({ budget, total }: { budget: number; total: number }) {
  const overBudget = total > budget;
  const difference = Math.abs(budget - total);

  return (
    <>
      <BudgetMeter budget={budget} total={total} />
      <dl className="price-summary">
        <div><dt>Товари</dt><dd><span data-motion-counter>{formatMoney(total)}</span></dd></div>
        <div><dt>Бюджет</dt><dd>{formatMoney(budget)}</dd></div>
        <div className="price-summary-total"><dt>{overBudget ? "Не вистачає" : "Залишок"}</dt><dd><span data-motion-counter>{formatMoney(difference)}</span></dd></div>
      </dl>
      {overBudget && (
        <div className="allergen-warning" role="status">
          <strong>Демо-приклад не вкладається у вибраний бюджет</strong>
          <span>Для цього набору не вистачає {formatMoney(difference)}.</span>
        </div>
      )}
    </>
  );
}
