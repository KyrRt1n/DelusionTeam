import type { ReactNode } from "react";

import { routes } from "../../app/routes.js";
import { MealPlanHttpError } from "../../features/mealPlan/mealPlanClient.js";
import { ButtonLink } from "../ui/Button.js";
import SignInButtons from "../auth/SignInButtons.js";

/** Error and not-found states of the plan pages, in the same container as the plan screens. */
export function PlanMessage({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <main className="completion-flow-root" id="top">
      <div className="completion-screen">
        <section className="flow-panel plan-message" aria-labelledby="plan-message-title">
          <div className="flow-heading">
            <h1 id="plan-message-title">{title}</h1>
            {text && <p>{text}</p>}
          </div>
          <div className="flow-actions plan-message-actions">
            {children}
            <ButtonLink variant="secondary" to={routes.store}>Створити новий план</ButtonLink>
          </div>
        </section>
      </div>
    </main>
  );
}

/** Neutral skeleton while a saved plan loads: same container width as the plan screens, no actions. */
export function PlanLoading() {
  return (
    <main className="completion-flow-root" id="top" aria-busy="true">
      <div className="completion-screen plan-loading">
        <span className="skeleton-status" role="status">Завантажуємо план…</span>
        <div className="plan-loading-heading" aria-hidden="true">
          <span className="skeleton-block skeleton-label" />
          <span className="skeleton-block plan-loading-title" />
          <span className="skeleton-block skeleton-description" />
        </div>
        <div className="plan-loading-cards" aria-hidden="true">
          {[0, 1].map((index) => (
            <div className="plan-loading-card" key={index}>
              <span className="skeleton-block plan-loading-photo" />
              <span className="skeleton-block skeleton-heading" />
              <span className="skeleton-block skeleton-line" />
              <span className="skeleton-block skeleton-line skeleton-line--short" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}

/** Shared loading/error/not-found rendering for the pages backed by GET /api/meal-plans/:id. */
export function planQueryMessage(query: { isPending: boolean; isError: boolean; error: unknown; data: unknown }): ReactNode {
  if (query.isPending) return <PlanLoading />;
  if (query.isError && query.error instanceof MealPlanHttpError && query.error.status === 401) {
    return (
      <PlanMessage title="Потрібен вхід" text="Щоб побачити збережений план, увійдіть через GitHub.">
        <SignInButtons />
      </PlanMessage>
    );
  }
  // A failed background refetch keeps the plan that is already loaded on screen.
  if (query.isError && query.data === undefined) return <PlanMessage title="Не вдалося завантажити план" text="Оновіть сторінку." />;
  if (query.data === null) return <PlanMessage title="План не знайдено" text="Такого плану немає у вашому акаунті." />;
  return null;
}
