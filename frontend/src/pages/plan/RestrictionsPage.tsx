import { AppIcon } from "../../components/ui/AppIcon.js";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { FlowActions, Progress } from "../../components/flow/FlowNavigation.js";
import { PlanningPreferenceFields, useMealPlan, usePlanningPreferences } from "../../features/mealPlan/MealPlanProvider.js";
import { addMealPlanExclusion, validateMealPlanConditions } from "../../features/mealPlan/validation.js";
import { allergenOptions } from "../../features/preferences/demoPreferences.js";

export default function RestrictionsPage() {
  const navigate = useNavigate();
  const { updateForm } = useMealPlan();
  const { form, preferences } = usePlanningPreferences();
  const [exclusionCandidate, setExclusionCandidate] = useState("");
  const [exclusionError, setExclusionError] = useState("");

  const continueToReview = () => {
    if (exclusionCandidate.trim() && !addExclusion()) return;
    const invalidConditions = Object.keys(validateMealPlanConditions(form)).length > 0;
    navigate(invalidConditions ? routes.conditions : routes.review, { state: invalidConditions ? { validateConditions: true } : null });
  };

  const addExclusion = () => {
    const result = addMealPlanExclusion(form.exclusions, exclusionCandidate);
    setExclusionError(result.error);
    if (result.error) return false;
    updateForm("exclusions", result.value);
    setExclusionCandidate("");
    return true;
  };

  return (
    <main className="flow-page" id="top">
      <Progress step={3} />
      <section className="flow-panel" aria-labelledby="restrictions-title">
        <div className="flow-heading">
          <h1 id="restrictions-title">Харчові обмеження</h1>
        </div>

        <PlanningPreferenceFields preferences={preferences}>
          <fieldset className="form-section">
            <legend>Виключити алергени й непереносимості</legend>
            <div className="allergen-chips">
              {allergenOptions.map(({ value, label }) => {
                const selected = form.allergens.includes(value);
                return (
                  <button key={value} type="button" className={selected ? "is-selected" : ""} aria-pressed={selected}
                    onClick={() => updateForm("allergens", selected ? form.allergens.filter((item) => item !== value) : [...form.allergens, value])}
                  >{label}</button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="form-section exclusion-builder">
              <legend>Не хочу їсти</legend>
              {form.exclusions.length > 0 && <div className="exclusion-tags" aria-label="Виключені продукти">{form.exclusions.map((item) => <button type="button" key={item} aria-label={`Прибрати ${item}`} onClick={() => updateForm("exclusions", form.exclusions.filter((value) => value !== item))}>{item}<AppIcon name="close" /></button>)}</div>}
              <div className="exclusion-add-row">
                <input className="text-input" aria-label="Назва продукту, який слід виключити" aria-invalid={Boolean(exclusionError)} maxLength={40} value={exclusionCandidate} onChange={(event) => { setExclusionCandidate(event.target.value); setExclusionError(""); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addExclusion(); } }} placeholder="Наприклад, оливки" />
                <button className="exclusion-add-button" type="button" onClick={addExclusion}><AppIcon name="plus" size={16} /> Додати</button>
              </div>
              {exclusionError && <small className="field-error" role="alert">{exclusionError}</small>}
          </fieldset>

          <FlowActions backTo={routes.conditions} nextTo={routes.review} nextLabel="Перевірити" onNext={continueToReview} />
        </PlanningPreferenceFields>
      </section>
    </main>
  );
}
