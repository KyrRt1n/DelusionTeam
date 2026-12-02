import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";

import { planRoutes, routes } from "../../app/routes.js";
import { AppIcon, type AppIconName } from "../../components/ui/AppIcon.js";
import { Button } from "../../components/ui/Button.js";
import { applySuggestion, describeSuggestion, parseConditionSuggestions, type ConditionSuggestion } from "../../features/mealPlan/conditionAdvice.js";
import { MealPlanHttpError, type PlanningProgress } from "../../features/mealPlan/mealPlanClient.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import { hasSelectedStore } from "../../features/mealPlan/planningDraft.js";
import type { MealPlanForm } from "../../features/mealPlan/types.js";
import { validateMealPlanConditions } from "../../features/mealPlan/validation.js";
import { useCreatePlan } from "../../features/mealPlan/useMealPlanApi.js";
import { catalogErrorMessage } from "../../features/silpo/catalogErrors.js";
import SignInButtons from "../../components/auth/SignInButtons.js";
import GlassSurface from "../../components/ui/GlassSurface.js";

export type PlanningFailure = { kind: "auth" | "conditions" | "store" | "retry"; message: string; suggestions?: ConditionSuggestion[] };

export function describePlanningFailure(error: unknown): PlanningFailure {
  if (error instanceof MealPlanHttpError) {
    if (error.status === 401) return { kind: "auth", message: "Щоб створити й зберегти план, увійдіть через GitHub. Після входу умови доведеться вказати ще раз." };
    if (error.code === "NO_MATCHING_DISHES") {
      const suggestions = parseConditionSuggestions(error.details);
      return {
        kind: "conditions",
        message: suggestions.length > 0
          ? "Немає страв, що відповідають умовам. Ось що допоможе (алергени ми не пропонуємо змінювати):"
          : "Немає страв, що відповідають умовам. Змініть умови й спробуйте ще раз.",
        suggestions,
      };
    }
    // The branch is not in the user's current catalog (e.g. Silpo was linked or dropped in another tab): a retry cannot help.
    if (error.status === 400 && error.details?.["field"] === "branchId") {
      return { kind: "store", message: "Обраний магазин більше недоступний. Будь ласка, оберіть інший магазин." };
    }
    const catalog = catalogErrorMessage(error.status);
    if (catalog) return { kind: "retry", message: catalog };
  }
  return { kind: "retry", message: "Не вдалося створити план. Перевірте з'єднання й спробуйте ще раз." };
}

/**
 * What must be fixed before a plan request may be sent, or null. The planning page can be reached by browser
 * Back/Forward with a draft the wizard would reject, so it checks the same rules as the wizard steps.
 */
export function planningBlocker(form: MealPlanForm): "store" | "conditions" | null {
  if (!hasSelectedStore(form)) return "store";
  return Object.keys(validateMealPlanConditions(form)).length > 0 ? "conditions" : null;
}

export const PLANNING_STEPS = [
  "Зберігаємо умови",
  "Підбираємо страви під техніку й обмеження",
  "Шукаємо товари в магазині",
  "Рахуємо упаковки та бюджет",
] as const;

const STEP_ICONS = ["save", "cooking", "search", "wallet"] as const satisfies readonly AppIconName[];

/** Before the backend's first report the wizard conditions are being saved (step 1). */
const STAGE_STEPS = { dishes: 1, products: 2, basket: 3 } as const satisfies Record<PlanningProgress["stage"], number>;

/** The step the backend has really reached. */
export function planningStepFor(progress: PlanningProgress | null): number {
  return progress ? STAGE_STEPS[progress.stage] : 0;
}

/** Each reached step stays on screen for a moment, so a fast answer still reads as a sequence, not a jump. */
const MIN_STEP_MS = 350;

function usePacedStep(target: number): number {
  const [shown, setShown] = useState(target);
  useEffect(() => {
    if (target < shown) setShown(target);
    if (target <= shown) return;
    const timer = setTimeout(() => setShown((current) => current + 1), MIN_STEP_MS);
    return () => clearTimeout(timer);
  }, [target, shown]);
  return shown;
}

/** "перевірено 12 варіантів" with Ukrainian plural forms. */
export function checkedVariantsLabel(count: number): string {
  const lastTwo = count % 100;
  const last = count % 10;
  const noun = lastTwo >= 11 && lastTwo <= 14 ? "варіантів" : last === 1 ? "варіант" : last >= 2 && last <= 4 ? "варіанти" : "варіантів";
  return `перевірено ${count} ${noun}`;
}

export default function PlanningPage() {
  const navigate = useNavigate();
  const { form, updateForm } = useMealPlan();
  const { mutate, isError, isPending, error, progress } = useCreatePlan();
  const step = usePacedStep(planningStepFor(progress));
  const checked = isPending && step === STAGE_STEPS.basket ? progress?.checkedVariants ?? 0 : 0;
  const startedRef = useRef(false);

  const start = useCallback(() => {
    // Without a branch from GET /api/branches there is nothing to plan against: back to the store step.
    // Invalid conditions would only end in a 400 from PUT /api/preferences: back to the conditions step.
    const blocker = planningBlocker(form);
    if (blocker === "store") {
      navigate(routes.store, { replace: true });
      return;
    }
    if (blocker === "conditions") {
      navigate(routes.conditions, { replace: true, state: { validateConditions: true } });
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

  // Leaving the failure screen replaces /plan/creating in history, so browser Back never lands on it and
  // silently sends another plan request the user did not confirm.
  const leave = (to: string, state: unknown = null) => navigate(to, { replace: true, state });

  const apply = (suggestion: ConditionSuggestion) => {
    const next = applySuggestion(form, suggestion);
    if (!next) return leave(suggestion.kind === "change_store" ? routes.store : routes.settings);
    updateForm("maxMinutes", next.maxMinutes);
    updateForm("appliances", next.appliances);
    updateForm("exclusions", next.exclusions);
    leave(routes.review);
  };

  return (
    <main className="flow-page" id="top">
      <section className={`flow-panel planning-panel${failure ? " is-failed" : ""}`} aria-labelledby="planning-title">
        <div className={`planning-orbit${isPending ? " is-running" : ""}${failure ? " is-failed" : ""}`} aria-hidden="true">
          <AppIcon key={failure ? "failed" : step} name={failure ? "warning" : STEP_ICONS[step] ?? "cooking"} />
        </div>
        <div className="flow-heading">
          <h1 id="planning-title">{failure ? "План не створено" : "Готуємо ваш план"}</h1>
          {/* The stepper names the step; the caption only counts it (and stays polite for screen readers). */}
          <p className="planning-caption" aria-live="polite">
            {failure ? `Зупинилися на кроці ${step + 1} із ${PLANNING_STEPS.length}` : `Крок ${step + 1} із ${PLANNING_STEPS.length}`}
            <span className="planning-caption-detail">{failure ? "" : ` · ${PLANNING_STEPS[step] ?? ""}`}</span>
            {/* Visible only: the counter changes often and would flood a polite live region. */}
            {!failure && checked > 0 && <span aria-hidden="true">{` · ${checkedVariantsLabel(checked)}`}</span>}
          </p>
        </div>
        <div className="planning-stepper" style={{ "--planning-step": step } as CSSProperties}>
          <GlassSurface className="planning-stepper-glass" elastic={false} blur={1.2} aria-hidden="true" />
          <ol className="planning-list">
            {PLANNING_STEPS.map((label, index) => {
              const state = index < step ? "is-complete" : index === step ? "is-active" : "is-pending";
              return (
                <li className={state} key={label} aria-current={index === step ? "step" : undefined}>
                  <span className="planning-marker">{index < step ? <AppIcon name="check" size={16} /> : index + 1}</span>
                  <span className="planning-label">{label}</span>
                  <span className="planning-status">{index < step ? "Готово" : index === step ? (isPending ? "Триває" : "Зупинено") : ""}</span>
                </li>
              );
            })}
          </ol>
        </div>
        {failure && (
          <>
            <div className={`flow-alert${failure.kind === "auth" ? " is-info" : ""}`} role="alert">
              <AppIcon name={failure.kind === "auth" ? "user" : "warning"} />
              <p>{failure.message}</p>
            </div>
            {failure.suggestions && failure.suggestions.length > 0 && (
              <ul className="condition-advice">
                {failure.suggestions.map((suggestion) => (
                  <li key={suggestion.kind}>
                    <span>{describeSuggestion(suggestion)}</span>
                    <Button variant="secondary" onClick={() => apply(suggestion)}>
                      {suggestion.kind === "change_store" ? "Обрати магазин" : applySuggestion(form, suggestion) ? "Застосувати" : "До налаштувань"}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flow-actions">
              <Button variant="secondary" onClick={() => leave(routes.review)}><AppIcon name="arrow-left" /> До перевірки</Button>
              {failure.kind === "auth" && <SignInButtons className="primary-button" withIcon />}
              {failure.kind === "conditions" && <Button onClick={() => leave(routes.conditions)}>Змінити умови</Button>}
              {failure.kind === "store" && <Button onClick={() => leave(routes.store)}>Обрати магазин</Button>}
              {failure.kind === "retry" && <Button onClick={start}><AppIcon name="refresh" /> Спробувати ще раз</Button>}
            </div>
          </>
        )}
      </section>
    </main>
  );
}
