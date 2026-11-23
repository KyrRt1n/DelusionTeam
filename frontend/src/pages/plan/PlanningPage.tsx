import { useCallback, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";

import { planRoutes, routes } from "../../app/routes.js";
import { AppIcon } from "../../components/ui/AppIcon.js";
import { Button } from "../../components/ui/Button.js";
import { MealPlanHttpError } from "../../features/mealPlan/mealPlanClient.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import { hasSelectedStore } from "../../features/mealPlan/planningDraft.js";
import { useCreatePlan } from "../../features/mealPlan/useMealPlanApi.js";

export type PlanningFailure = { kind: "auth" | "conditions" | "retry"; message: string };

export function describePlanningFailure(error: unknown): PlanningFailure {
  if (error instanceof MealPlanHttpError) {
    if (error.status === 401) return { kind: "auth", message: "Щоб створити й зберегти план, увійдіть через GitHub. Після входу умови доведеться вказати ще раз." };
    if (error.code === "NO_MATCHING_DISHES") return { kind: "conditions", message: "Жодна страва не підходить під обрані техніку, час і обмеження. Змініть умови й спробуйте ще раз." };
    if (error.status === 424 || error.status === 429) return { kind: "retry", message: "Каталог магазину тимчасово недоступний. Спробуйте за хвилину." };
  }
  return { kind: "retry", message: "Не вдалося створити план. Перевірте з'єднання й спробуйте ще раз." };
}

export default function PlanningPage() {
  const navigate = useNavigate();
  const { form } = useMealPlan();
  const { mutate, isError, error } = useCreatePlan();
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
          <p className="eyebrow">Розрахунок плану</p>
          <h1 id="planning-title">Готуємо ваш план</h1>
          <p>Зберігаємо умови, підбираємо страви та рахуємо цілі упаковки в каталозі обраного магазину.</p>
        </div>
        <ol className="planning-list">
          <li className="is-complete"><span><AppIcon name="check" size={16} /></span>Зберігаємо умови</li>
          <li className="is-complete"><span><AppIcon name="check" size={16} /></span>Підбираємо страви під техніку й обмеження</li>
          <li className="is-complete"><span><AppIcon name="check" size={16} /></span>Зіставляємо з каталогом</li>
          <li className="is-active"><span>4</span>Рахуємо упаковки та бюджет</li>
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
