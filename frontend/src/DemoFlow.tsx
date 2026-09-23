import { useState } from "react";

import DemoPlanCompletion, { type CompletionStep } from "./DemoPlanCompletion.js";

type FlowStep = 1 | 2 | 3 | 4 | 5 | 6 | CompletionStep;
type StoreId = "vasylkivska" | "antonovycha";
type Goal = "Підтримання" | "Схуднення" | "Набір маси";
type Priority = "Збалансовано" | "Більше білка" | "Економія";

type FlowState = {
  storeId: StoreId;
  appliances: string[];
  budget: number;
  servings: number;
  maxMinutes: number;
  goal: Goal;
  priority: Priority;
  peanutExcluded: boolean;
  exclusions: string;
  wish: string;
};

const stores = {
  vasylkivska: {
    name: "Сільпо, вул. Велика Васильківська",
    meta: "Голосіївський район · Самовивіз",
  },
  antonovycha: {
    name: "Сільпо, вул. Антоновича",
    meta: "Печерський район · Самовивіз",
  },
} as const;

const applianceOptions = ["Плита", "Духовка", "Мікрохвильовка", "Блендер"] as const;
const timeOptions = [15, 30, 45, 60] as const;
const progressLabels = ["Магазин", "Умови", "Обмеження", "Перевірка"] as const;

const initialState: FlowState = {
  storeId: "vasylkivska",
  appliances: ["Плита"],
  budget: 250,
  servings: 2,
  maxMinutes: 30,
  goal: "Підтримання",
  priority: "Більше білка",
  peanutExcluded: true,
  exclusions: "Гриби",
  wish: "",
};

function Progress({ step }: { step: FlowStep }) {
  const activeStep = Math.min(step, 4);

  return (
    <ol className="flow-progress" aria-label="Прогрес створення плану">
      {progressLabels.map((label, index) => {
        const number = index + 1;
        const isDone = number < activeStep || step > 4;
        const isActive = number === activeStep && step <= 4;

        return (
          <li className={isDone ? "is-done" : isActive ? "is-active" : ""} key={label}>
            <span>{isDone ? "✓" : number}</span>
            <small>{label}</small>
          </li>
        );
      })}
    </ol>
  );
}

function ChoiceButton({ active, children, onClick }: { active: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button className={`choice-button${active ? " is-selected" : ""}`} type="button" aria-pressed={active} onClick={onClick}>
      {children}
    </button>
  );
}

function FlowActions({ back, next, nextLabel = "Далі" }: { back: () => void; next: () => void; nextLabel?: string }) {
  return (
    <div className="flow-actions">
      <button className="secondary-button" type="button" onClick={back}>← Назад</button>
      <button className="primary-button" type="button" onClick={next}>{nextLabel} <span aria-hidden="true">→</span></button>
    </div>
  );
}

export default function DemoFlow({ onExit, initialStep = 1 }: { onExit: () => void; initialStep?: FlowStep }) {
  const [step, setStep] = useState<FlowStep>(initialStep);
  const [form, setForm] = useState<FlowState>(initialState);

  const goTo = (nextStep: FlowStep) => {
    setStep(nextStep);
    window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
  };

  const update = <Key extends keyof FlowState>(key: Key, value: FlowState[Key]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const toggleAppliance = (appliance: string) => {
    const isSelected = form.appliances.includes(appliance);
    update("appliances", isSelected
      ? form.appliances.filter((item) => item !== appliance)
      : [...form.appliances, appliance]);
  };

  const selectedStore = stores[form.storeId];

  return (
    <main className={step >= 7 ? "completion-flow-root" : "flow-page"} id="top">
      {step <= 4 && <Progress step={step} />}

      {step === 1 && (
        <section className="flow-panel" aria-labelledby="store-title">
          <div className="flow-heading">
            <p className="eyebrow">Крок 1 із 4</p>
            <h1 id="store-title">Де будемо купувати продукти?</h1>
            <p>Оберіть магазин для контексту каталогу. Зараз використовуються демонстраційні дані.</p>
          </div>

          <div className="demo-callout"><strong>Демо-каталог</strong><span>Ціни та наявність нижче не є актуальними даними магазину.</span></div>

          <label className="field-label" htmlFor="store-search">Район або адреса</label>
          <input className="text-input" id="store-search" placeholder="Наприклад, Голосіївський район" />
          <p className="field-help">Точна адреса не зберігається за замовчуванням.</p>

          <div className="store-list" role="radiogroup" aria-label="Демонстраційні магазини">
            {(Object.entries(stores) as [StoreId, (typeof stores)[StoreId]][]).map(([id, store]) => (
              <button className={`store-card${form.storeId === id ? " is-selected" : ""}`} type="button" role="radio" aria-checked={form.storeId === id} onClick={() => update("storeId", id)} key={id}>
                <span className="store-pin" aria-hidden="true">⌖</span>
                <span><strong>{store.name}</strong><small>{store.meta}</small><em>Демо-дані</em></span>
                <span className="radio-mark" aria-hidden="true" />
              </button>
            ))}
          </div>

          <FlowActions back={onExit} next={() => goTo(2)} nextLabel="Далі: умови" />
        </section>
      )}

      {step === 2 && (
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
              <input className="text-input" type="number" min="1" value={form.budget} onChange={(event) => update("budget", Number(event.target.value))} />
            </label>

            <div className="form-section">
              <span className="field-label">Кількість порцій</span>
              <div className="stepper">
                <button type="button" aria-label="Зменшити кількість порцій" onClick={() => update("servings", Math.max(1, form.servings - 1))}>−</button>
                <strong>{form.servings}</strong>
                <button type="button" aria-label="Збільшити кількість порцій" onClick={() => update("servings", Math.min(8, form.servings + 1))}>+</button>
              </div>
            </div>

            <fieldset className="form-section form-section-wide">
              <legend>Максимальний час</legend>
              <div className="segmented-options">
                {timeOptions.map((minutes) => (
                  <ChoiceButton active={form.maxMinutes === minutes} onClick={() => update("maxMinutes", minutes)} key={minutes}>{minutes === 60 ? "До 1 години" : `${minutes} хв`}</ChoiceButton>
                ))}
              </div>
            </fieldset>
          </div>

          <FlowActions back={() => goTo(1)} next={() => goTo(3)} nextLabel="Далі: обмеження" />
        </section>
      )}

      {step === 3 && (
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
              {(["Схуднення", "Підтримання", "Набір маси"] as Goal[]).map((goal) => <ChoiceButton active={form.goal === goal} onClick={() => update("goal", goal)} key={goal}>{goal}</ChoiceButton>)}
            </div>
          </fieldset>

          <fieldset className="form-section">
            <legend>Пріоритет</legend>
            <div className="segmented-options">
              {(["Більше білка", "Економія", "Збалансовано"] as Priority[]).map((priority) => <ChoiceButton active={form.priority === priority} onClick={() => update("priority", priority)} key={priority}>{priority}</ChoiceButton>)}
            </div>
          </fieldset>

          <label className={`allergen-card${form.peanutExcluded ? " is-selected" : ""}`}>
            <input type="checkbox" checked={form.peanutExcluded} onChange={(event) => update("peanutExcluded", event.target.checked)} />
            <span aria-hidden="true">🥜</span>
            <span><strong>Арахіс</strong><small>Виключити страви та непідтверджені товари</small></span>
          </label>

          <div className="form-grid">
            <label className="form-section">Не хочу їсти
              <input className="text-input" value={form.exclusions} onChange={(event) => update("exclusions", event.target.value)} placeholder="Наприклад, гриби" />
            </label>
            <label className="form-section">Додаткове побажання
              <textarea className="text-input" maxLength={280} value={form.wish} onChange={(event) => update("wish", event.target.value)} placeholder="Необов’язково" />
              <small className="character-count">{form.wish.length}/280</small>
            </label>
          </div>

          <FlowActions back={() => goTo(2)} next={() => goTo(4)} nextLabel="Перевірити" />
        </section>
      )}

      {step === 4 && (
        <section className="flow-panel" aria-labelledby="review-title">
          <div className="flow-heading">
            <p className="eyebrow">Крок 4 із 4</p>
            <h1 id="review-title">Перевірте налаштування</h1>
            <p>Усе можна змінити до запуску демонстраційного підбору.</p>
          </div>

          <div className="review-grid">
            <article className="review-card"><span>Магазин</span><h2>{selectedStore.name}</h2><p>{selectedStore.meta}</p><button type="button" onClick={() => goTo(1)}>Змінити</button></article>
            <article className="review-card"><span>Кухня і час</span><h2>{form.appliances.join(", ") || "Не обрано"}</h2><p>До {form.maxMinutes} хвилин</p><button type="button" onClick={() => goTo(2)}>Змінити</button></article>
            <article className="review-card"><span>Бюджет і порції</span><h2>{form.budget.toFixed(0)} грн</h2><p>{form.servings} порції</p><button type="button" onClick={() => goTo(2)}>Змінити</button></article>
            <article className="review-card review-card-safe"><span>Ціль та обмеження</span><h2>{form.goal} · {form.priority}</h2><p>{form.peanutExcluded ? "Без арахісу" : "Арахіс не виключено"}{form.exclusions ? ` · Без: ${form.exclusions}` : ""}</p><button type="button" onClick={() => goTo(3)}>Змінити</button></article>
          </div>

          <div className="info-callout">Cooksi покаже 2 демонстраційні варіанти, перевірить обрану техніку й обмеження та перерахує вартість цілих упаковок.</div>
          <FlowActions back={() => goTo(3)} next={() => goTo(5)} nextLabel="Створити demo-план" />
        </section>
      )}

      {step === 5 && (
        <section className="flow-panel planning-panel" aria-labelledby="planning-title">
          <div className="planning-orbit" aria-hidden="true"><span>🍲</span></div>
          <div className="flow-heading">
            <p className="eyebrow">Демонстраційний розрахунок</p>
            <h1 id="planning-title">Готуємо ваш план</h1>
            <p>У реальному продукті тут працюватимуть каталог і модуль підбору. Зараз показуємо готовий demo-результат.</p>
          </div>
          <ol className="planning-list">
            <li className="is-complete"><span>✓</span>Підбираємо страви</li>
            <li className="is-complete"><span>✓</span>Перевіряємо техніку й обмеження</li>
            <li className="is-complete"><span>✓</span>Зіставляємо з demo-каталогом</li>
            <li className="is-active"><span>4</span>Рахуємо упаковки та бюджет</li>
          </ol>
          <FlowActions back={() => goTo(4)} next={() => goTo(6)} nextLabel="Показати результат" />
        </section>
      )}

      {step === 6 && (
        <section className="flow-panel results-panel" aria-labelledby="results-title">
          <div className="flow-heading">
            <p className="eyebrow">Demo-результат</p>
            <h1 id="results-title">Ваші варіанти вечері</h1>
            <p>Приклади для перевірки інтерфейсу. Ціни, наявність і поживність не перевірялися в реальному каталозі.</p>
          </div>

          <div className="summary-strip">
            <span>{form.servings} порції</span><span>до {form.maxMinutes} хв</span><span>{form.budget.toFixed(0)} грн</span><span>{form.priority.toLowerCase()}</span><strong>Демо-дані</strong>
          </div>

          <div className="meal-grid">
            <article className="meal-card is-recommended">
              <span className="meal-badge">Рекомендуємо</span>
              <div className="meal-photo meal-photo-chicken" role="img" aria-label="Куряче філе з гречкою та овочами" />
              <div className="meal-content"><h2>Куряче філе з гречкою та овочами</h2><p>25 хв · Плита · 2 порції</p><div className="meal-metrics"><span><strong>≈ 620</strong><small>ккал / порція*</small></span><span><strong>42 г</strong><small>білка*</small></span></div><div className="meal-price"><span><strong>216,40 грн</strong><small>за демонстраційні покупки</small></span><em>33,60 грн залишиться</em></div><button className="primary-button" type="button" onClick={() => goTo(7)}>Переглянути страву</button></div>
            </article>
            <article className="meal-card">
              <span className="meal-badge meal-badge-neutral">Економний варіант</span>
              <div className="meal-photo meal-photo-omelette" role="img" aria-label="Омлет з тунцем та зеленню" />
              <div className="meal-content"><h2>Омлет з тунцем та зеленню</h2><p>20 хв · Плита · 2 порції</p><div className="meal-metrics"><span><strong>≈ 510</strong><small>ккал / порція*</small></span><span><strong>35 г</strong><small>білка*</small></span></div><div className="meal-price"><span><strong>198,70 грн</strong><small>за демонстраційні покупки</small></span><em>51,30 грн залишиться</em></div><button className="secondary-button" type="button" onClick={() => goTo(4)}>Змінити налаштування</button></div>
            </article>
          </div>
          <p className="result-note">* Орієнтовне значення для демонстрації. Не є медичною або дієтологічною рекомендацією.</p>
          <button className="text-button" type="button" onClick={onExit}>← Повернутися на головну</button>
        </section>
      )}

      {step >= 7 && <DemoPlanCompletion step={step as CompletionStep} onNavigate={goTo} />}
    </main>
  );
}
