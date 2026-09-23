import { useRef, useState } from "react";
import { Link } from "react-router-dom";

import { routes } from "../app/routes.js";
import { allergenOptions, preferenceAppliances, preferenceGoals, preferencePriorities, type PreferenceGoal, type PreferencePriority } from "../features/preferences/demoPreferences.js";
import { validateExclusionCandidate, validatePreferences } from "../features/preferences/validation.js";

export default function SettingsPage() {
  const [appliances, setAppliances] = useState<string[]>(["Плита", "Духовка", "Мікрохвильовка"]);
  const [budget, setBudget] = useState(250);
  const [period, setPeriod] = useState<"meal" | "day">("meal");
  const [servings, setServings] = useState(2);
  const [minutes, setMinutes] = useState(25);
  const [goal, setGoal] = useState<PreferenceGoal>("Набір маси");
  const [priority, setPriority] = useState<PreferencePriority>("Більше білка");
  const [allergens, setAllergens] = useState<string[]>(["Арахіс"]);
  const [exclusions, setExclusions] = useState<string[]>(["Гриби"]);
  const [newExclusion, setNewExclusion] = useState("");
  const [exclusionError, setExclusionError] = useState("");
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [saved, setSaved] = useState(false);
  const appliancesRef = useRef<HTMLDivElement>(null);
  const budgetRef = useRef<HTMLInputElement>(null);
  const errors = validatePreferences({ appliances, budget });

  const toggle = (value: string, selected: string[], update: (next: string[]) => void) => {
    update(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
    setSaved(false);
  };

  const addExclusion = () => {
    const value = newExclusion.trim();
    const error = validateExclusionCandidate(value, exclusions);
    setExclusionError(error);
    if (error) return;

    setExclusions((current) => [...current, value]);
    setNewExclusion("");
    setSaved(false);
  };

  const saveSettings = () => {
    setValidationAttempted(true);
    setSaved(false);

    if (errors.appliances) {
      appliancesRef.current?.focus();
      return;
    }
    if (errors.budget) {
      budgetRef.current?.focus();
      return;
    }

    setSaved(true);
  };

  return (
    <main className="secondary-page settings-page" id="top">
      <div className="settings-hero">
        <p className="eyebrow">Конфігурація профілю</p>
        <h1>Налаштування</h1>
        <p>Збережіть типові параметри, щоб створювати демонстраційні плани швидше.</p>
      </div>

      {saved && <div className="success-banner" role="status">Налаштування збережено у поточному frontend-сеансі.</div>}

      <div className="settings-layout">
        <div className="settings-main">
          <section className="secondary-card settings-section">
            <div className="card-heading"><h2>Типові параметри кухні</h2><span>Розділ 01</span></div>
            <p>Оберіть техніку, яку можна використовувати у рецептах.</p>
            <div className="settings-choice-grid" ref={appliancesRef} tabIndex={-1} aria-describedby={validationAttempted && errors.appliances ? "settings-appliances-error" : undefined}>
              {preferenceAppliances.map((appliance) => <button className={appliances.includes(appliance) ? "is-selected" : ""} type="button" aria-pressed={appliances.includes(appliance)} onClick={() => toggle(appliance, appliances, setAppliances)} key={appliance}><span aria-hidden="true">{appliance === "Плита" ? "♨" : appliance === "Духовка" ? "▣" : appliance === "Мікрохвильовка" ? "▦" : "♜"}</span><strong>{appliance}</strong><small>{appliances.includes(appliance) ? "Обрано" : "Не обрано"}</small></button>)}
            </div>
            {validationAttempted && errors.appliances && <p className="field-error" id="settings-appliances-error" role="alert">{errors.appliances}</p>}
            <div className="settings-form-grid">
              <label>Типовий бюджет, грн<input ref={budgetRef} className={validationAttempted && errors.budget ? "has-error" : ""} type="number" min="1" max="100000" value={budget} aria-invalid={Boolean(validationAttempted && errors.budget)} aria-describedby={validationAttempted && errors.budget ? "settings-budget-error" : undefined} onChange={(event) => { setBudget(Number(event.target.value)); setSaved(false); }} />{validationAttempted && errors.budget && <small className="validation-message" id="settings-budget-error" role="alert">{errors.budget}</small>}</label>
              <fieldset><legend>Бюджет на</legend><div className="settings-segments"><button className={period === "meal" ? "is-selected" : ""} type="button" onClick={() => { setPeriod("meal"); setSaved(false); }}>Один прийом їжі</button><button className={period === "day" ? "is-selected" : ""} type="button" onClick={() => { setPeriod("day"); setSaved(false); }}>День</button></div></fieldset>
              <div><span className="settings-label">Кількість порцій</span><div className="settings-stepper"><button type="button" onClick={() => { setServings(Math.max(1, servings - 1)); setSaved(false); }}>−</button><strong>{servings} порції</strong><button type="button" onClick={() => { setServings(Math.min(8, servings + 1)); setSaved(false); }}>＋</button></div></div>
              <fieldset><legend>Максимальний час</legend><div className="settings-segments">{[15, 25, 40, 60].map((value) => <button className={minutes === value ? "is-selected" : ""} type="button" onClick={() => { setMinutes(value); setSaved(false); }} key={value}>{value === 60 ? "Будь-який" : `${value} хв`}</button>)}</div></fieldset>
            </div>
          </section>

          <section className="secondary-card settings-section">
            <div className="card-heading"><h2>Харчові цілі та пріоритети</h2><span>Розділ 02</span></div>
            <fieldset><legend>Ціль раціону</legend><div className="settings-choice-grid goals">{preferenceGoals.map((item) => <button className={goal === item ? "is-selected" : ""} type="button" onClick={() => { setGoal(item); setSaved(false); }} key={item}><strong>{item}</strong><small>{item === "Схуднення" ? "Помірний дефіцит" : item === "Підтримання" ? "Стабільний баланс" : "Більше енергії"}</small></button>)}</div></fieldset>
            <fieldset><legend>Пріоритет у виборі страв</legend><div className="settings-segments">{preferencePriorities.map((item) => <button className={priority === item ? "is-selected" : ""} type="button" onClick={() => { setPriority(item); setSaved(false); }} key={item}>{item}</button>)}</div></fieldset>
            <Link className="profile-settings-link" to={routes.profile}>Власні параметри: вік, зріст, вага →</Link>
          </section>

          <section className="secondary-card settings-section">
            <div className="card-heading"><h2>Алергії та харчові обмеження</h2><span>Розділ 03</span></div>
            <fieldset><legend>Виключити алергени</legend><div className="allergen-chips">{allergenOptions.map((item) => <button className={allergens.includes(item) ? "is-selected" : ""} type="button" aria-pressed={allergens.includes(item)} onClick={() => toggle(item, allergens, setAllergens)} key={item}>{item}</button>)}</div></fieldset>
            <div className="exclusion-input"><span>Не хочу їсти</span><div>{exclusions.map((item) => <button type="button" onClick={() => { setExclusions((current) => current.filter((value) => value !== item)); setSaved(false); }} key={item}>{item} ×</button>)}<input aria-label="Додати небажаний інгредієнт" value={newExclusion} maxLength={40} aria-invalid={Boolean(exclusionError)} aria-describedby={exclusionError ? "exclusion-error" : undefined} onChange={(event) => { setNewExclusion(event.target.value); setExclusionError(""); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addExclusion(); } }} placeholder="Додати інгредієнт" /><button type="button" onClick={addExclusion}>Додати</button></div>{exclusionError && <small className="validation-message" id="exclusion-error" role="alert">{exclusionError}</small>}</div>
            <div className="settings-safety-note"><strong>Попередження про безпеку</strong><span>Cooksi враховує вибрані обмеження, але склад фабричних продуктів потрібно повторно перевіряти на упаковці.</span></div>
          </section>
        </div>

        <aside className="settings-aside">
          <section className="secondary-card"><p className="eyebrow">Активний профіль</p><h2>Demo-профіль</h2><p>25 років · 180 см · 73 кг</p><Link className="secondary-button full-button" to={routes.profile}>Редагувати параметри</Link></section>
          <section className="secondary-card privacy-card"><h2>Приватність та дані</h2><ul><li>Точна адреса не зберігається.</li><li>Поживність є приблизною оцінкою.</li><li>Зовнішні дії потребують підтвердження.</li></ul></section>
          <section className="settings-save-card"><p>Зміни застосовуються лише до frontend-demo у поточній вкладці.</p><button className="primary-button full-button" type="button" onClick={saveSettings}>Зберегти налаштування</button><button className="text-button full-button" type="button" onClick={() => window.location.reload()}>Скасувати зміни</button></section>
        </aside>
      </div>
    </main>
  );
}
