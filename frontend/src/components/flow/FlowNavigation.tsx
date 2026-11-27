import { AppIcon } from "../ui/AppIcon.js";
import { useEffect, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { progressLabels } from "../../features/mealPlan/demoData.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import { getAvailablePlanningStep, getNavigablePlanningStep, reachPlanningStep, type PlanningStep } from "../../features/mealPlan/planningDraft.js";
import { Button } from "../ui/Button.js";

const stepRoutes = { 1: routes.store, 2: routes.conditions, 3: routes.restrictions, 4: routes.review } as const;

export function getStepDestination(step: PlanningStep, currentStep: PlanningStep, navigableStep: PlanningStep) {
  return step !== currentStep && step <= navigableStep ? stepRoutes[step] : null;
}

export function Progress({ step }: { step: PlanningStep }) {
  const { form, reachedStep, markPlanningStepReached } = useMealPlan();
  const draft = reachPlanningStep({ form, reachedStep }, step);
  const availableStep = getAvailablePlanningStep(draft);
  const navigableStep = getNavigablePlanningStep(draft);

  useEffect(() => { markPlanningStepReached(step); }, [step, markPlanningStepReached]);

  return (
    <nav aria-label="Кроки створення плану">
    <ol className="flow-progress">
      {progressLabels.map((label, index) => {
        const number = (index + 1) as PlanningStep;
        const isActive = number === step;
        const destination = getStepDestination(number, step, navigableStep);
        const isDone = !isActive && number <= availableStep && destination !== null;
        const content = <><span aria-hidden="true">{isDone ? <AppIcon name="check" size={16} /> : number}</span><small>{label}</small></>;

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

export function FlowActions({ backTo, nextTo, nextLabel = "Далі", nextDisabled = false, onNext }: { backTo: string; nextTo: string; nextLabel?: string; nextDisabled?: boolean; onNext?: () => void }) {
  const navigate = useNavigate();

  return (
    <div className="flow-actions">
      <Button variant="secondary" onClick={() => navigate(backTo)}><AppIcon name="arrow-left" /> Назад</Button>
      <Button disabled={nextDisabled} onClick={() => onNext ? onNext() : navigate(nextTo)}>{nextLabel} <AppIcon name="arrow-right" /></Button>
    </div>
  );
}
