import { routes } from "../../app/routes.js";
import { ChoiceButton, FlowActions, Progress } from "../../components/flow/FlowNavigation.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import type { Goal, Priority } from "../../features/mealPlan/types.js";

export default function RestrictionsPage() {
  const { form, updateForm } = useMealPlan();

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
          <div className="segmented-options">
            {(["Схуднення", "Підтримання", "Набір маси"] as Goal[]).map((goal) => <ChoiceButton active={form.goal === goal} onClick={() => updateForm("goal", goal)} key={goal}>{goal}</ChoiceButton>)}
          </div>
        </fieldset>

        <fieldset className="form-section">
          <legend>Пріоритет</legend>
          <div className="segmented-options">
            {(["Більше білка", "Економія", "Збалансовано"] as Priority[]).map((priority) => <ChoiceButton active={form.priority === priority} onClick={() => updateForm("priority", priority)} key={priority}>{priority}</ChoiceButton>)}
          </div>
        </fieldset>

        <label className={`allergen-card${form.peanutExcluded ? " is-selected" : ""}`}>
          <input type="checkbox" checked={form.peanutExcluded} onChange={(event) => updateForm("peanutExcluded", event.target.checked)} />
          <span aria-hidden="true">🥜</span>
          <span><strong>Арахіс</strong><small>Виключити страви та непідтверджені товари</small></span>
        </label>

        <div className="form-grid">
          <label className="form-section">Не хочу їсти
            <input className="text-input" value={form.exclusions} onChange={(event) => updateForm("exclusions", event.target.value)} placeholder="Наприклад, гриби" />
          </label>
          <label className="form-section">Додаткове побажання
            <textarea className="text-input" maxLength={280} value={form.wish} onChange={(event) => updateForm("wish", event.target.value)} placeholder="Необов’язково" />
            <small className="character-count">{form.wish.length}/280</small>
          </label>
        </div>

        <FlowActions backTo={routes.conditions} nextTo={routes.review} nextLabel="Перевірити" />
      </section>
    </main>
  );
}
