import { planRoutes, routes } from "../app/routes.js";
import { AppIcon } from "../components/ui/AppIcon.js";
import { Button, ButtonLink } from "../components/ui/Button.js";
import { formatMoney } from "../features/mealPlan/demoData.js";
import { MealPlanHttpError, type MealPlanListItem } from "../features/mealPlan/mealPlanClient.js";
import { useMealPlan } from "../features/mealPlan/MealPlanProvider.js";
import { formatDateTime, formatPortionScale } from "../features/mealPlan/planFormat.js";
import { useMealPlanList } from "../features/mealPlan/useMealPlanApi.js";

export type SavedPlansView = "loading" | "unauthorized" | "error" | "empty" | "list";

export function savedPlansView(query: { isPending: boolean; isError: boolean; error: unknown; data: MealPlanListItem[] | undefined }): SavedPlansView {
  if (query.isPending) return "loading";
  if (query.isError) return query.error instanceof MealPlanHttpError && query.error.status === 401 ? "unauthorized" : "error";
  return (query.data?.length ?? 0) === 0 ? "empty" : "list";
}

function SavedPlanCard({ plan }: { plan: MealPlanListItem }) {
  const difference = plan.budget - plan.totalPrice;
  return (
    <article className="saved-plan-card saved-plan-card--real">
      <div className="saved-plan-copy">
        <small>Збережено {formatDateTime(plan.createdAt)}</small>
        <h2>{plan.dishTitles.join(" · ") || "План без страв"}</h2>
        <div className="detail-badges">
          {plan.status === "over_budget" && <span className="badge-danger">Перевищує бюджет</span>}
          {plan.catalog.isDemoData && <span>демо-дані</span>}
          {Math.abs(plan.portionScale - 1) > 1e-9 && <span>порція {formatPortionScale(plan.portionScale)}</span>}
        </div>
        <div className="plan-meta"><span><AppIcon name="servings" /> {plan.servings} порції</span><span><AppIcon name="wallet" /> бюджет {formatMoney(plan.budget)}</span></div>
        <div className="saved-plan-footer">
          <span>
            <small>Сума товарів на момент збереження</small>
            <strong>{formatMoney(plan.totalPrice)}</strong>
            <small>{difference >= 0 ? `у межах бюджету, залишок ${formatMoney(difference)}` : `більше за бюджет на ${formatMoney(-difference)}`}</small>
          </span>
          <ButtonLink variant="secondary" to={planRoutes.result(plan.mealPlanId)}>Відкрити план <AppIcon name="arrow-right" size={17} /></ButtonLink>
        </div>
      </div>
    </article>
  );
}

export default function SavedPlansPage() {
  const { startNewPlan } = useMealPlan();
  const query = useMealPlanList();
  const view = savedPlansView(query);

  return (
    <main className="secondary-page plans-page" id="top">
      <div className="secondary-heading-row">
        <div>
          <p className="eyebrow">Історія</p>
          <h1>Мої плани</h1>
          <p>Кожен успішно підібраний план зберігається автоматично. Ціни й наявність у збережених планах — на момент збереження.</p>
        </div>
        <ButtonLink to={routes.store} onClick={startNewPlan}><AppIcon name="plus" /> Створити новий план</ButtonLink>
      </div>

      {view === "loading" && <div className="info-callout" role="status">Завантажуємо збережені плани…</div>}

      {view === "unauthorized" && (
        <section className="plans-empty" aria-labelledby="plans-auth-title">
          <AppIcon name="user" />
          <h2 id="plans-auth-title">Потрібен вхід</h2>
          <p>Збережені плани прив'язані до акаунта. Увійдіть через GitHub, щоб побачити свої плани.</p>
          <a className="auth-login-button" href="/api/auth/github">Увійти через GitHub</a>
        </section>
      )}

      {view === "error" && (
        <section className="plans-empty" aria-labelledby="plans-error-title">
          <AppIcon name="warning" />
          <h2 id="plans-error-title">Не вдалося завантажити плани</h2>
          <p>Перевірте з'єднання й спробуйте ще раз.</p>
          <Button onClick={() => void query.refetch()}><AppIcon name="refresh" /> Спробувати ще раз</Button>
        </section>
      )}

      {view === "empty" && (
        <section className="plans-empty" aria-labelledby="empty-plans-title">
          <AppIcon name="plans" />
          <h2 id="empty-plans-title">Збережених планів ще немає</h2>
          <p>Підберіть страви — успішний план збережеться тут автоматично.</p>
          <ButtonLink to={routes.store} onClick={startNewPlan}>Підібрати страви</ButtonLink>
        </section>
      )}

      {view === "list" && (
        <section className="saved-plan-grid" aria-label="Збережені плани">
          {(query.data ?? []).map((plan) => <SavedPlanCard plan={plan} key={plan.mealPlanId} />)}
        </section>
      )}
    </main>
  );
}
