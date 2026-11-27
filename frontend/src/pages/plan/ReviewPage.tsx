import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { FlowActions, Progress } from "../../components/flow/FlowNavigation.js";
import { PlanningPreferenceFields, usePlanningPreferences } from "../../features/mealPlan/MealPlanProvider.js";
import { timeOptions } from "../../features/mealPlan/demoData.js";
import { formToProfileUpdate, hasSavedPlanningConditions } from "../../features/mealPlan/planRequest.js";
import { hasSelectedStore } from "../../features/mealPlan/planningDraft.js";
import type { MealPlanForm } from "../../features/mealPlan/types.js";
import { validateMealPlanConditions } from "../../features/mealPlan/validation.js";
import { allergenOptions } from "../../features/preferences/demoPreferences.js";
import { editableProfile, getPreferences, initialProfile } from "../../features/preferences/preferencesClient.js";
import { useSavePreferences } from "../../features/preferences/usePreferences.js";

export function getReviewSummary(form: Pick<MealPlanForm, "appliances" | "budget" | "maxMinutes"> & Partial<Pick<MealPlanForm, "storeId">>) {
  const errors = validateMealPlanConditions(form);
  const storeMissing = form.storeId !== undefined && !hasSelectedStore({ storeId: form.storeId });
  const conditionErrors = Object.values(errors);
  return {
    budgetLabel: errors.budget ? "Уточніть бюджет" : `${new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 2 }).format(form.budget)} грн`,
    timeLabel: timeOptions.find((option) => option.value === form.maxMinutes)?.label ?? `До ${form.maxMinutes} хвилин`,
    errors: [...(storeMissing ? ["Оберіть магазин"] : []), ...conditionErrors],
    conditionErrors,
    storeMissing,
  };
}

export default function ReviewPage() {
  const navigate = useNavigate();
  const { form, preferences, savedProfile } = usePlanningPreferences();
  const savePreferences = useSavePreferences();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const summary = getReviewSummary(form);
  const allergens = allergenOptions.filter(({ value }) => form.allergens.includes(value)).map(({ label }) => label);
  const needsSave = !hasSavedPlanningConditions(form, savedProfile);
  const conditionsInvalid = summary.errors.length > 0;

  const continueToPlanning = async () => {
    if (summary.storeMissing) { navigate(routes.store); return; }
    if (conditionsInvalid) { navigate(routes.conditions, { state: { validateConditions: true } }); return; }
    if (!needsSave) { navigate(routes.planning); return; }

    setSaving(true);
    setSaveError("");
    try {
      const latest = await getPreferences();
      if (latest.status === "unauthorized") {
        void preferences.refetch();
        return;
      }
      const base = latest.status === "ready" ? editableProfile(latest.profile) : initialProfile;
      await savePreferences(formToProfileUpdate(form, base));
      navigate(routes.planning);
    } catch {
      setSaveError("Не вдалося зберегти умови. Спробуйте ще раз.");
    } finally {
      setSaving(false);
    }
  };

  const nextLabel = summary.storeMissing ? "Обрати магазин"
    : conditionsInvalid ? "Виправити умови"
      : saving ? "Зберігаємо…" : needsSave ? "Зберегти умови й створити план" : "Створити план";

  return (
    <main className="flow-page" id="top">
      <Progress step={4} />
      <section className="flow-panel" aria-labelledby="review-title">
        <div className="flow-heading">
          <h1 id="review-title">Перевірте умови плану</h1>
        </div>

        <PlanningPreferenceFields preferences={preferences}>
          <div className="review-grid">
            <article className="review-card"><span>Магазин</span><h2>{form.storeName || "Магазин не обрано"}</h2>{summary.storeMissing ? <p className="field-error" role="alert">Оберіть магазин для цього плану.</p> : form.storeMeta && <p>{form.storeMeta}</p>}<button type="button" aria-label="Змінити магазин" onClick={() => navigate(routes.store)}>Змінити</button></article>
            <article className="review-card"><span>Кухня і час</span><h2>{form.appliances.join(", ") || "Не обрано"}</h2><p>{summary.timeLabel}</p><button type="button" aria-label="Змінити техніку й час" onClick={() => navigate(routes.conditions)}>Змінити</button></article>
            <article className="review-card"><span>Бюджет на весь план</span><h2>{summary.budgetLabel}</h2><p>Кількість порцій: {form.servings}</p><button type="button" aria-label="Змінити бюджет і порції" onClick={() => navigate(routes.conditions)}>Змінити</button></article>
            <article className="review-card review-card-safe"><span>Харчові обмеження</span><h2>{allergens.length || form.exclusions.length ? "Виключено" : "Без обмежень"}</h2>{allergens.length > 0 && <p>Алергени: {allergens.join(", ")}</p>}{form.exclusions.length > 0 && <p>Продукти: {form.exclusions.join(", ")}</p>}<button type="button" aria-label="Змінити харчові обмеження" onClick={() => navigate(routes.restrictions)}>Змінити</button></article>
          </div>

          {summary.conditionErrors.length > 0 && <div className="field-error" role="alert">Перед створенням плану виправте умови: {summary.conditionErrors.join(". ")}</div>}
          {!conditionsInvalid && needsSave && <p className="field-help">Ці умови збережуться в профілі перед підбором. Вони діятимуть і для наступних планів, навіть якщо цього разу страви не знайдуться.</p>}
          {saveError && <p className="field-error" role="alert">{saveError}</p>}
          <FlowActions backTo={routes.restrictions} nextTo={routes.planning} nextLabel={nextLabel} nextDisabled={saving} onNext={() => void continueToPlanning()} />
        </PlanningPreferenceFields>
      </section>
    </main>
  );
}
