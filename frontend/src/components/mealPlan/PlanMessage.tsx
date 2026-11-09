import type { ReactNode } from "react";

import { routes } from "../../app/routes.js";
import { MealPlanHttpError } from "../../features/mealPlan/mealPlanClient.js";
import { ButtonLink } from "../ui/Button.js";

export function PlanMessage({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <main className="flow-page" id="top">
      <section className="flow-panel" aria-labelledby="plan-message-title">
        <div className="flow-heading">
          <h1 id="plan-message-title">{title}</h1>
          <p>{text}</p>
        </div>
        <div className="flow-actions">
          {children}
          <ButtonLink variant="secondary" to={routes.store}>Створити новий план</ButtonLink>
        </div>
      </section>
    </main>
  );
}

/** Shared loading/error/not-found rendering for the pages backed by GET /api/meal-plans/:id. */
export function planQueryMessage(query: { isPending: boolean; isError: boolean; error: unknown; data: unknown }): ReactNode {
  if (query.isPending) return <PlanMessage title="Завантажуємо план" text="Читаємо збережений план із бази даних." />;
  if (query.isError) {
    return query.error instanceof MealPlanHttpError && query.error.status === 401
      ? <PlanMessage title="Потрібен вхід" text="Щоб побачити збережений план, увійдіть через GitHub.">
          <a className="auth-login-button" href="/api/auth/github">Увійти через GitHub</a>
        </PlanMessage>
      : <PlanMessage title="Не вдалося завантажити план" text="Сталася помилка під час читання плану. Оновіть сторінку або створіть новий план." />;
  }
  if (query.data === null) return <PlanMessage title="План не знайдено" text="Такого плану немає в вашому акаунті. Створіть новий." />;
  return null;
}
