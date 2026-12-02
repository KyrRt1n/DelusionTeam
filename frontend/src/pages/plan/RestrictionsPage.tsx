import { AppIcon } from "../../components/ui/AppIcon.js";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { ChoiceButton, FlowActions, Progress } from "../../components/flow/FlowNavigation.js";
import MotionChoices from "../../components/ui/MotionChoices.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import type { Goal, MealPlanForm, Priority } from "../../features/mealPlan/types.js";
import { activityOptions, allergenOptions } from "../../features/preferences/demoPreferences.js";
import { usePreferences } from "../../features/preferences/usePreferences.js";
import { addMealPlanExclusion, parseMealPlanExclusions, removeMealPlanExclusion, validateMealPlanConditions } from "../../features/mealPlan/validation.js";

export default function RestrictionsPage() {
  const navigate = useNavigate();
  const { form, updateForm } = useMealPlan();
  const [exclusionCandidate, setExclusionCandidate] = useState("");
  const [exclusionError, setExclusionError] = useState("");
  const exclusions = parseMealPlanExclusions(form.exclusions);
  const preferences = usePreferences();
  const profile = preferences.data?.status === "ready" ? preferences.data.profile : null;
  const activity = profile ? activityOptions.find((option) => option.value === profile.activityLevel)?.label.toLowerCase() : null;

  const toggleAllergen = (value: MealPlanForm["allergens"][number]) => {
    updateForm("allergens", form.allergens.includes(value) ? form.allergens.filter((item) => item !== value) : [...form.allergens, value]);
  };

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
          <p className="eyebrow flow-step-count">Крок 3 із 4</p>
          <h1 id="restrictions-title">Ціль та харчові обмеження</h1>
        </div>

        {profile && (
          <div className="profile-card">
            <span className="profile-avatar" aria-hidden="true"><AppIcon name="user" size={22} /></span>
            <span><strong>{profile.isDemoProfile ? "Демо-профіль" : "Ваші параметри"}</strong><small>{profile.ageYears} років · {profile.heightCm} см · {profile.weightKg} кг{activity ? ` · ${activity} активність` : ""}</small></span>
            <Link className="text-button" to={routes.profile}>Змінити</Link>
          </div>
        )}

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

        <fieldset className="form-section">
          <legend>Виключити алергени й непереносимості</legend>
          <div className="allergen-chips">
            {allergenOptions.map((item) => <button className={form.allergens.includes(item.value) ? "is-selected" : ""} type="button" aria-pressed={form.allergens.includes(item.value)} onClick={() => toggleAllergen(item.value)} key={item.value}>{item.label}</button>)}
          </div>
        </fieldset>

        <div className="form-grid">
          <fieldset className="form-section exclusion-builder">
            <legend>Не хочу їсти</legend>
            <div className="exclusion-add-row">
              <input className="text-input" aria-label="Назва продукту, який слід виключити" aria-invalid={Boolean(exclusionError)} maxLength={40} value={exclusionCandidate} onChange={(event) => { setExclusionCandidate(event.target.value); setExclusionError(""); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addExclusion(); } }} placeholder="Наприклад, оливки" />
              <button className="exclusion-add-button" type="button" onClick={addExclusion}><AppIcon name="plus" size={16} /> Додати</button>
            </div>
            {exclusionError && <small className="field-error" role="alert">{exclusionError}</small>}
            {exclusions.length > 0 && <div className="exclusion-tags" aria-label="Виключені продукти">{exclusions.map((item) => <button type="button" key={item} aria-label={`Прибрати ${item}`} onClick={() => updateForm("exclusions", removeMealPlanExclusion(form.exclusions, item))}>{item}<AppIcon name="close" /></button>)}</div>}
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
