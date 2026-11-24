import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { planRoutes, routes } from "../../app/routes.js";
import { AppIcon } from "../../components/ui/AppIcon.js";
import { Button } from "../../components/ui/Button.js";
import { MealPlanHttpError } from "../../features/mealPlan/mealPlanClient.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import { hasSelectedStore } from "../../features/mealPlan/planningDraft.js";
import { useCreatePlan } from "../../features/mealPlan/useMealPlanApi.js";
import { catalogErrorMessage } from "../../features/silpo/catalogErrors.js";

export type PlanningFailure = { kind: "auth" | "conditions" | "retry"; message: string };

export function describePlanningFailure(error: unknown): PlanningFailure {
  if (error instanceof MealPlanHttpError) {
    if (error.status === 401) return { kind: "auth", message: "Щоб створити й зберегти план, увійдіть через GitHub. Після входу умови доведеться вказати ще раз." };
    if (error.code === "NO_MATCHING_DISHES") return { kind: "conditions", message: "Жодна страва не підходить під обрані техніку, час і обмеження. Змініть умови й спробуйте ще раз." };
    const catalog = catalogErrorMessage(error.status);
    if (catalog) return { kind: "retry", message: catalog };
  }
  return { kind: "retry", message: "Не вдалося створити план. Перевірте з'єднання й спробуйте ще раз." };
}

export const PLANNING_STEPS = [
  "Зберігаємо умови",
  "Підбираємо страви під техніку й обмеження",
  "Шукаємо товари в магазині",
  "Рахуємо упаковки та бюджет",
] as const;

/**
 * The backend answers once, so the steps are paced by elapsed time: an approximation that keeps the screen
 * alive while the store catalog responds. The last step stays active until the plan arrives.
 */
const STEP_STARTS_MS = [0, 700, 1800, 4000] as const;

export function activePlanningStep(elapsedMs: number): number {
  let active = 0;
  STEP_STARTS_MS.forEach((start, index) => { if (elapsedMs >= start) active = index; });
  return active;
}

function usePlanningStep(running: boolean): number {
  const [elapsed, setElapsed] = useState(0);
  const startedAt = useRef<number | null>(null);
  useEffect(() => {
    if (!running) return;
    // A retry continues from the step already reached instead of starting the list over.
    const base = startedAt.current ?? Date.now();
    startedAt.current = base;
    const timer = setInterval(() => setElapsed(Date.now() - base), 250);
    return () => clearInterval(timer);
  }, [running]);
  return activePlanningStep(elapsed);
}

export default function PlanningPage() {
  const navigate = useNavigate();
  const { form } = useMealPlan();
  const { mutate, isError, isPending, error } = useCreatePlan();
  const step = usePlanningStep(isPending);
  const startedRef = useRef(false);

  const start = useCallback(() => {
    // Without a branch from GET /api/branches there is nothing to plan against: back to the store step.
    if (!hasSelectedStore(form)) {
      navigate(routes.store, { replace: true });
      return;
    }
    mutate(form, { onSuccess: (plan) => navigate(planRoutes.result(plan.mealPlanId), { replace: true }) });
  }, [form, mutate, navigate]);

  // StrictMode runs effects twice in development; the ref keeps this to ONE creation request.
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    start();
  }, [start]);

  const failure = isError ? describePlanningFailure(error) : null;

  return (
    <main className="flow-page" id="top">
      <section className="flow-panel planning-panel" aria-labelledby="planning-title">
        <div className="planning-orbit" aria-hidden="true"><AppIcon name="cooking" /></div>
        <div className="flow-heading">
          <h1 id="planning-title">Готуємо ваш план</h1>
        </div>
        <ol className="planning-list">
          {PLANNING_STEPS.map((label, index) => {
            const state = index < step ? "is-complete" : index === step ? "is-active" : "";
            return (
              <li className={state} key={label} aria-current={index === step ? "step" : undefined}>
                <span>{index < step ? <AppIcon name="check" size={16} /> : index + 1}</span>{label}
              </li>
            );
          })}
        </ol>
        {failure && (
          <>
            <div className="field-error" role="alert">{failure.message}</div>
            <div className="flow-actions">
              <Button variant="secondary" onClick={() => navigate(routes.review)}><AppIcon name="arrow-left" /> До перевірки</Button>
              {failure.kind === "auth" && <a className="auth-login-button" href="/api/auth/github"><AppIcon name="user" size={17} /> Увійти через GitHub</a>}
              {failure.kind === "conditions" && <Button onClick={() => navigate(routes.conditions)}>Змінити умови</Button>}
              {failure.kind === "retry" && <Button onClick={start}><AppIcon name="refresh" /> Спробувати ще раз</Button>}
            </div>
          </>
        )}
      </section>
    </main>
  );
}
