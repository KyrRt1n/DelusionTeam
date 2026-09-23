import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { ChoiceButton, FlowActions, Progress } from "../../components/flow/FlowNavigation.js";
import { applianceOptions, timeOptions } from "../../features/mealPlan/demoData.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import { validateMealPlanConditions } from "../../features/mealPlan/validation.js";

export default function ConditionsPage() {
  const navigate = useNavigate();
  const { form, toggleAppliance, updateForm } = useMealPlan();
  const [validationAttempted, setValidationAttempted] = useState(false);
  const appliancesRef = useRef<HTMLFieldSetElement>(null);
  const budgetRef = useRef<HTMLInputElement>(null);
  const errors = validateMealPlanConditions(form);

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
          <p className="eyebrow">Крок 2 із 4</p>
          <h1 id="conditions-title">Ваші умови на сьогодні</h1>
          <p>Вкажіть практичні рамки — під них ми відфільтруємо демонстраційні варіанти.</p>
        </div>

        <div className="form-grid">
          <fieldset className="form-section form-section-wide" ref={appliancesRef} tabIndex={-1} aria-describedby={validationAttempted && errors.appliances ? "appliances-error" : undefined}>
            <legend>Що є на кухні?</legend>
            <div className="choice-grid">
              {applianceOptions.map((appliance) => (
                <ChoiceButton active={form.appliances.includes(appliance)} onClick={() => toggleAppliance(appliance)} key={appliance}>{appliance}</ChoiceButton>
              ))}
            </div>
            {validationAttempted && errors.appliances && <p className="field-error" id="appliances-error" role="alert">{errors.appliances}</p>}
          </fieldset>

          <label className="form-section">Бюджет, грн
            <input ref={budgetRef} className={`text-input${validationAttempted && errors.budget ? " has-error" : ""}`} type="number" min="1" max="100000" value={form.budget} aria-invalid={Boolean(validationAttempted && errors.budget)} aria-describedby={validationAttempted && errors.budget ? "budget-error" : undefined} onChange={(event) => updateForm("budget", Number(event.target.value))} />
            {validationAttempted && errors.budget && <small className="field-error" id="budget-error" role="alert">{errors.budget}</small>}
          </label>

          <div className="form-section">
            <span className="field-label">Кількість порцій</span>
            <div className="stepper">
              <button type="button" aria-label="Зменшити кількість порцій" onClick={() => updateForm("servings", Math.max(1, form.servings - 1))}>−</button>
              <strong>{form.servings}</strong>
              <button type="button" aria-label="Збільшити кількість порцій" onClick={() => updateForm("servings", Math.min(8, form.servings + 1))}>+</button>
            </div>
          </div>

          <fieldset className="form-section form-section-wide">
            <legend>Максимальний час</legend>
            <div className="segmented-options">
              {timeOptions.map((minutes) => (
                <ChoiceButton active={form.maxMinutes === minutes} onClick={() => updateForm("maxMinutes", minutes)} key={minutes}>{minutes === 60 ? "До 1 години" : `${minutes} хв`}</ChoiceButton>
              ))}
            </div>
          </fieldset>
        </div>

        <FlowActions backTo={routes.store} nextTo={routes.restrictions} nextLabel="Далі: обмеження" onNext={continueToRestrictions} />
      </section>
    </main>
  );
}
