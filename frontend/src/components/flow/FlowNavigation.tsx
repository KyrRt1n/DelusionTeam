import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";

import { progressLabels } from "../../features/mealPlan/demoData.js";

export function Progress({ step }: { step: 1 | 2 | 3 | 4 }) {
  return (
    <ol className="flow-progress" aria-label="Прогрес створення плану">
      {progressLabels.map((label, index) => {
        const number = index + 1;
        const isDone = number < step;
        const isActive = number === step;

        return (
          <li className={isDone ? "is-done" : isActive ? "is-active" : ""} key={label}>
            <span>{isDone ? "✓" : number}</span>
            <small>{label}</small>
          </li>
        );
      })}
    </ol>
  );
}

export function ChoiceButton({ active, children, onClick }: { active: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <button className={`choice-button${active ? " is-selected" : ""}`} type="button" aria-pressed={active} onClick={onClick}>
      {children}
    </button>
  );
}

export function FlowActions({ backTo, nextTo, nextLabel = "Далі", onNext }: { backTo: string; nextTo: string; nextLabel?: string; onNext?: () => void }) {
  const navigate = useNavigate();

  return (
    <div className="flow-actions">
      <button className="secondary-button" type="button" onClick={() => navigate(backTo)}>← Назад</button>
      <button className="primary-button" type="button" onClick={() => onNext ? onNext() : navigate(nextTo)}>{nextLabel} <span aria-hidden="true">→</span></button>
    </div>
  );
}
