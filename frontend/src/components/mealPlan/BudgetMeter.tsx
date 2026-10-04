import { useEffect, useRef } from "react";

import { formatMoney } from "../../features/mealPlan/demoData.js";
import { playMotion } from "../ui/motion.js";

export function budgetUsage(budget: number, total: number) {
  if (!Number.isFinite(budget) || budget <= 0 || !Number.isFinite(total) || total < 0) return null;
  const ratio = total / budget;
  return { fraction: Math.min(ratio, 1), percent: Math.round(ratio * 100), tone: ratio > 1 ? "over" : ratio >= 0.85 ? "near" : "within" };
}

export default function BudgetMeter({ budget, total }: { budget: number; total: number }) {
  const barRef = useRef<HTMLSpanElement>(null);
  const previousRef = useRef(0);
  const usage = budgetUsage(budget, total);
  const fraction = usage?.fraction ?? 0;
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const interrupted = bar.getAnimations().some((animation) => animation.playState === "running");
    const start = interrupted ? getComputedStyle(bar).transform : `scaleX(${previousRef.current})`;
    playMotion(bar, [{ transform: start }, { transform: `scaleX(${fraction})` }], { duration: 620 });
    previousRef.current = fraction;
  }, [fraction]);
  useEffect(() => {
    const bar = barRef.current;
    return () => bar?.getAnimations().forEach((animation) => animation.cancel());
  }, []);
  if (!usage) return null;
  return (
    <div className={`budget-meter budget-meter-${usage.tone}`}>
      <div className="budget-meter-heading"><span>Використано бюджету</span><strong data-motion-counter>{usage.percent}%</strong></div>
      <div className="budget-meter-track" role="meter" aria-label="Використано бюджету" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(usage.percent, 100)} aria-valuetext={`${usage.percent}% · ${formatMoney(total)} із ${formatMoney(budget)}`}>
        <span ref={barRef} style={{ transform: `scaleX(${fraction})` }} />
      </div>
    </div>
  );
}
