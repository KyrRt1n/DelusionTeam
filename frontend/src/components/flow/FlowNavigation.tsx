import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { progressLabels } from "../../features/mealPlan/demoData.js";
import { Button } from "../ui/Button.js";

type PlanningStep = 1 | 2 | 3 | 4;
const stepRoutes = { 1: routes.store, 2: routes.conditions, 3: routes.restrictions, 4: routes.review } as const;

export function getStepDestination(step: PlanningStep, currentStep: PlanningStep) {
  return step < currentStep ? stepRoutes[step] : null;
}

export function Progress({ step }: { step: PlanningStep }) {
  return (
    <nav aria-label="Кроки створення плану">
    <ol className="flow-progress">
      {progressLabels.map((label, index) => {
        const number = (index + 1) as PlanningStep;
        const isDone = number < step;
        const isActive = number === step;
        const destination = getStepDestination(number, step);
        const content = <><span aria-hidden="true">{isDone ? "✓" : number}</span><small>{label}</small></>;

        return (
          <li className={isDone ? "is-done" : isActive ? "is-active" : ""} key={label}>
            {destination ? (
              <Link className="step-link" to={destination} aria-label={`Крок ${number}: ${label}`}>{content}</Link>
            ) : (
              <span className="step-link" aria-label={`Крок ${number}: ${label}`} aria-current={isActive ? "step" : undefined} aria-disabled={isActive ? undefined : true}>{content}</span>
            )}
          </li>
        );
      })}
    </ol>
    </nav>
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
      <Button variant="secondary" onClick={() => navigate(backTo)}>← Назад</Button>
      <Button onClick={() => onNext ? onNext() : navigate(nextTo)}>{nextLabel} <span aria-hidden="true">→</span></Button>
    </div>
  );
}
