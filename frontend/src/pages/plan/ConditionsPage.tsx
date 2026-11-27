import { AppIcon } from "../../components/ui/AppIcon.js";
import { ApplianceIcon } from "../../components/ui/ApplianceIcon.js";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { ChoiceButton, FlowActions, Progress } from "../../components/flow/FlowNavigation.js";
import { InputField, parseNumberInputValue } from "../../components/ui/InputField.js";
import MotionChoices from "../../components/ui/MotionChoices.js";
import { timeOptions } from "../../features/mealPlan/demoData.js";
import { PlanningPreferenceFields, useMealPlan, usePlanningPreferences } from "../../features/mealPlan/MealPlanProvider.js";
import { preferenceAppliances } from "../../features/preferences/demoPreferences.js";
import { validateMealPlanConditions } from "../../features/mealPlan/validation.js";

export default function ConditionsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { toggleAppliance, updateForm } = useMealPlan();
  const { form, preferences } = usePlanningPreferences();
  const validateOnArrival = (location.state as { validateConditions?: boolean } | null)?.validateConditions === true;
  const [validationAttempted, setValidationAttempted] = useState(validateOnArrival);
  const appliancesRef = useRef<HTMLFieldSetElement>(null);
  const budgetRef = useRef<HTMLInputElement>(null);
  const errors = validateMealPlanConditions(form);

  useEffect(() => {
    if (!validateOnArrival) return;
    setValidationAttempted(true);
    if (errors.appliances) appliancesRef.current?.focus();
    else if (errors.budget) budgetRef.current?.focus();
  }, [location.key]);

  const continueToRestrictions = () => {
    setValidationAttempted(true);

    if (errors.appliances) {
      appliancesRef.current?.focus();
      return;
    }
    if (errors.budget) {
      budgetRef.current?.focus();
      return;
    }

    navigate(routes.restrictions);
  };

  return (
    <main className="flow-page" id="top">
      <Progress step={2} />
      <section className="flow-panel" aria-labelledby="conditions-title">
        <div className="flow-heading">
          <h1 id="conditions-title">Ваші умови на сьогодні</h1>
        </div>

        <PlanningPreferenceFields preferences={preferences}>
          <div className="form-grid">
            <fieldset className="form-section form-section-wide" ref={appliancesRef} tabIndex={-1} aria-describedby={validationAttempted && errors.appliances ? "appliances-error" : undefined}>
              <legend>Що є на кухні?</legend>
              <div className="choice-grid">
                {preferenceAppliances.map((appliance) => (
                  <ChoiceButton active={form.appliances.includes(appliance.label)} onClick={() => toggleAppliance(appliance.label)} key={appliance.value}><ApplianceIcon name={appliance.value} />{appliance.label}</ChoiceButton>
                ))}
              </div>
              {validationAttempted && errors.appliances && <p className="field-error" id="appliances-error" role="alert">{errors.appliances}</p>}
            </fieldset>

            <InputField ref={budgetRef} containerClassName="form-section" label="Бюджет на весь план, грн" inputClassName={`text-input${validationAttempted && errors.budget ? " has-error" : ""}`} type="number" min="0.01" step="0.01" max="100000" value={form.budget} error={validationAttempted ? errors.budget : undefined} errorId="budget-error" onChange={(event) => updateForm("budget", parseNumberInputValue(event.target.value))} />

            <div className="form-section">
              <span className="field-label">Кількість порцій</span>
              <div className="stepper">
                <button type="button" aria-label="Зменшити кількість порцій" disabled={form.servings <= 1} onClick={() => updateForm("servings", form.servings - 1)}><AppIcon name="minus" /></button>
                <strong aria-live="polite" aria-atomic="true"><span data-motion-counter style={{ display: "inline-block" }}>{form.servings}</span></strong>
                <button type="button" aria-label="Збільшити кількість порцій" disabled={form.servings >= 12} onClick={() => updateForm("servings", form.servings + 1)}><AppIcon name="plus" /></button>
              </div>
            </div>

            <fieldset className="form-section form-section-wide">
              <legend>Максимальний час на страву</legend>
              <MotionChoices className="cooking-time-options" value={String(form.maxMinutes)}>
                {timeOptions.map((option) => (
                  <button className={`choice-button${form.maxMinutes === option.value ? " is-selected" : ""}${"fullWidth" in option ? " cooking-time-option-wide" : ""}`} type="button" aria-pressed={form.maxMinutes === option.value} onClick={() => updateForm("maxMinutes", option.value)} key={option.value}>{option.label}</button>
                ))}
              </MotionChoices>
              {!timeOptions.some((option) => option.value === form.maxMinutes) && <p className="field-help">Встановлено {form.maxMinutes} хв.</p>}
            </fieldset>
          </div>

          <FlowActions backTo={routes.store} nextTo={routes.restrictions} nextLabel="Далі: обмеження" onNext={continueToRestrictions} />
        </PlanningPreferenceFields>
      </section>
    </main>
  );
}
