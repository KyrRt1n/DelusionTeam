import { routes } from "../../app/routes.js";
import { ChoiceButton, FlowActions, Progress } from "../../components/flow/FlowNavigation.js";
import { applianceOptions, timeOptions } from "../../features/mealPlan/demoData.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";

export default function ConditionsPage() {
  const { form, toggleAppliance, updateForm } = useMealPlan();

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
          <fieldset className="form-section form-section-wide">
            <legend>Що є на кухні?</legend>
            <div className="choice-grid">
              {applianceOptions.map((appliance) => (
                <ChoiceButton active={form.appliances.includes(appliance)} onClick={() => toggleAppliance(appliance)} key={appliance}>{appliance}</ChoiceButton>
              ))}
            </div>
            {form.appliances.length === 0 && <p className="field-error">Оберіть хоча б один прилад.</p>}
          </fieldset>

          <label className="form-section">Бюджет, грн
            <input className="text-input" type="number" min="1" value={form.budget} onChange={(event) => updateForm("budget", Number(event.target.value))} />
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

        <FlowActions backTo={routes.store} nextTo={routes.restrictions} nextLabel="Далі: обмеження" />
      </section>
    </main>
  );
}
