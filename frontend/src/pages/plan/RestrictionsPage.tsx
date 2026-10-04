import { AppIcon } from "../../components/ui/AppIcon.js";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { ChoiceButton, FlowActions, Progress } from "../../components/flow/FlowNavigation.js";
import MotionChoices from "../../components/ui/MotionChoices.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import type { Goal, Priority } from "../../features/mealPlan/types.js";
import { addMealPlanExclusion, parseMealPlanExclusions, removeMealPlanExclusion, validateMealPlanConditions } from "../../features/mealPlan/validation.js";

export default function RestrictionsPage() {
  const navigate = useNavigate();
  const { form, updateForm } = useMealPlan();
  const [exclusionCandidate, setExclusionCandidate] = useState("");
  const [exclusionError, setExclusionError] = useState("");
  const exclusions = parseMealPlanExclusions(form.exclusions);

  const continueToReview = () => {
    const invalidConditions = Object.keys(validateMealPlanConditions(form)).length > 0;
    navigate(invalidConditions ? routes.conditions : routes.review, { state: invalidConditions ? { validateConditions: true } : null });
  };

  const addExclusion = () => {
    const result = addMealPlanExclusion(form.exclusions, exclusionCandidate);
    setExclusionError(result.error);
    if (result.error) return;
    updateForm("exclusions", result.value);
    setExclusionCandidate("");
  };

  return (
    <main className="flow-page" id="top">
      <Progress step={3} />
      <section className="flow-panel" aria-labelledby="restrictions-title">
        <div className="flow-heading">
          <p className="eyebrow">Крок 3 із 4</p>
          <h1 id="restrictions-title">Ціль та харчові обмеження</h1>
          <p>Демо-профіль допомагає оцінити порцію і не є універсальною рекомендацією.</p>
        </div>

        <div className="profile-card"><span className="profile-avatar" aria-hidden="true">25</span><span><strong>Швидкий demo-профіль</strong><small>25 років · 180 см · 73 кг · помірна активність</small></span><span className="selected-pill">Обрано</span></div>

        <fieldset className="form-section">
          <legend>Ціль</legend>
          <MotionChoices className="segmented-options" value={form.goal}>
            {(["Схуднення", "Підтримання", "Набір маси"] as Goal[]).map((goal) => <ChoiceButton active={form.goal === goal} onClick={() => updateForm("goal", goal)} key={goal}>{goal}</ChoiceButton>)}
          </MotionChoices>
        </fieldset>

        <fieldset className="form-section">
          <legend>Пріоритет</legend>
          <MotionChoices className="segmented-options" value={form.priority}>
            {(["Більше білка", "Економія", "Збалансовано"] as Priority[]).map((priority) => <ChoiceButton active={form.priority === priority} onClick={() => updateForm("priority", priority)} key={priority}>{priority}</ChoiceButton>)}
          </MotionChoices>
        </fieldset>

        <label className={`allergen-card${form.peanutExcluded ? " is-selected" : ""}`}>
          <input type="checkbox" checked={form.peanutExcluded} onChange={(event) => updateForm("peanutExcluded", event.target.checked)} />
          <AppIcon name="peanut" />
          <span><strong>Арахіс</strong><small>Виключити страви та непідтверджені товари</small></span>
        </label>

        <div className="form-grid">
          <fieldset className="form-section exclusion-builder">
            <legend>Не хочу їсти</legend>
            {exclusions.length > 0 && <div className="exclusion-tags" aria-label="Виключені продукти">{exclusions.map((item) => <button type="button" key={item} aria-label={`Прибрати ${item}`} onClick={() => updateForm("exclusions", removeMealPlanExclusion(form.exclusions, item))}>{item}<AppIcon name="close" /></button>)}</div>}
            <div className="exclusion-add-row">
              <input className="text-input" aria-label="Назва продукту, який слід виключити" aria-invalid={Boolean(exclusionError)} maxLength={40} value={exclusionCandidate} onChange={(event) => { setExclusionCandidate(event.target.value); setExclusionError(""); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addExclusion(); } }} placeholder="Наприклад, оливки" />
              <button className="exclusion-add-button" type="button" onClick={addExclusion}><AppIcon name="plus" size={16} /> Додати</button>
            </div>
            {exclusionError && <small className="field-error" role="alert">{exclusionError}</small>}
          </fieldset>
          <label className="form-section">Додаткове побажання
            <textarea className="text-input" maxLength={280} value={form.wish} onChange={(event) => updateForm("wish", event.target.value)} placeholder="Необов’язково" />
            <small className="character-count">{form.wish.length}/280</small>
          </label>
        </div>

        <FlowActions backTo={routes.conditions} nextTo={routes.review} nextLabel="Перевірити" onNext={continueToReview} />
      </section>
    </main>
  );
}
