import { AppIcon } from "../components/ui/AppIcon.js";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { routes } from "../app/routes.js";
import { Button, ButtonLink } from "../components/ui/Button.js";
import { ApplianceIcon } from "../components/ui/ApplianceIcon.js";
import { InputField, parseNumberInputValue } from "../components/ui/InputField.js";
import { useSuccessToast } from "../components/ui/SuccessToastProvider.js";
import MotionChoices from "../components/ui/MotionChoices.js";
import { normalizeCookingTimeLimit, timeOptions } from "../features/mealPlan/demoData.js";
import { allergenOptions, preferenceAppliances, preferenceGoals } from "../features/preferences/demoPreferences.js";
import { editableProfile, initialProfile, type ProfileUpdate } from "../features/preferences/preferencesClient.js";
import { usePreferences, useSavePreferences } from "../features/preferences/usePreferences.js";
import { validateExclusionCandidate, validatePreferences } from "../features/preferences/validation.js";
import PageSkeleton from "../components/ui/PageSkeleton.js";
import SilpoConnectionCard from "../features/silpo/SilpoConnectionCard.js";

function settingsDraft(profile: ProfileUpdate): ProfileUpdate {
  const draft = editableProfile(profile);
  return { ...draft, maxCookingMinutes: normalizeCookingTimeLimit(draft.maxCookingMinutes) };
}

export default function SettingsPage() {
  const preferences = usePreferences();
  const notifySuccess = useSuccessToast();
  const savePreferences = useSavePreferences();
  const [draft, setDraft] = useState<ProfileUpdate>(
    settingsDraft(preferences.data?.status === "ready" ? preferences.data.profile : initialProfile),
  );
  const [newExclusion, setNewExclusion] = useState("");
  const [exclusionError, setExclusionError] = useState("");
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const appliancesRef = useRef<HTMLDivElement>(null);
  const budgetRef = useRef<HTMLInputElement>(null);
  const errors = validatePreferences({ appliances: draft.appliances, budget: draft.budgetPerDay });

  useEffect(() => {
    if (preferences.data?.status === "ready") setDraft(settingsDraft(preferences.data.profile));
    if (preferences.data?.status === "missing") setDraft(settingsDraft(initialProfile));
  }, [preferences.data]);

  const update = <Key extends keyof ProfileUpdate>(key: Key, value: ProfileUpdate[Key]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setSaveError("");
  };

  const toggleAppliance = (value: ProfileUpdate["appliances"][number]) => {
    update("appliances", draft.appliances.includes(value)
      ? draft.appliances.filter((item) => item !== value) : [...draft.appliances, value]);
  };
  const toggleAllergen = (value: ProfileUpdate["allergens"][number]) => {
    update("allergens", draft.allergens.includes(value)
      ? draft.allergens.filter((item) => item !== value) : [...draft.allergens, value]);
  };

  const addExclusion = () => {
    const value = newExclusion.trim();
    const error = validateExclusionCandidate(value, draft.exclusions);
    setExclusionError(error);
    if (error) return;

    update("exclusions", [...draft.exclusions, value]);
    setNewExclusion("");
  };

  const saveSettings = async () => {
    setValidationAttempted(true);
    setSaveError("");

    if (errors.appliances) {
      appliancesRef.current?.focus();
      return;
    }
    if (errors.budget) {
      budgetRef.current?.focus();
      return;
    }

    setSaving(true);
    try {
      await savePreferences(draft);
      notifySuccess("Налаштування збережено у вашому профілі.");
    } catch {
      setSaveError("Не вдалося зберегти налаштування. Спробуйте ще раз.");
    } finally {
      setSaving(false);
    }
  };

  if (preferences.isPending) return <PageSkeleton variant="settings" />;

  if (preferences.isError || preferences.data?.status === "unauthorized") {
    return <main className="secondary-page settings-page" id="top"><h1>Налаштування</h1>
      {preferences.isError && <div role="alert">Не вдалося завантажити налаштування. <Button onClick={() => void preferences.refetch()}><AppIcon name="refresh" /> Спробувати ще раз</Button></div>}
      {preferences.data?.status === "unauthorized" && <p role="status">Спочатку увійдіть через GitHub. Якщо профілю ще немає, кнопка його створення зʼявиться після входу. Для входу потрібен налаштований GitHub OAuth на сервері.</p>}
    </main>;
  }

  return (
    <main className="secondary-page settings-page" id="top">
      <div className="settings-hero">
        <p className="eyebrow">Конфігурація профілю</p>
        <h1>Налаштування</h1>
        <p>Збережіть свої параметри, щоб вони були доступні після наступного входу.</p>
      </div>

      {preferences.data?.status === "missing" && <div className="info-callout" role="status"><strong>Профіль ще не створено.</strong> Перевірте початкові demo-значення та збережіть їх, щоб створити профіль.</div>}
      {saveError && <div className="field-error" role="alert">{saveError}</div>}

      <div className="settings-layout">
        <div className="settings-main">
          <section className="secondary-card settings-section">
            <div className="card-heading"><h2>Типові параметри кухні</h2><span>Розділ 01</span></div>
            <p>Оберіть техніку, яку можна використовувати у рецептах.</p>
            <div className="settings-choice-grid" ref={appliancesRef} tabIndex={-1} aria-describedby={validationAttempted && errors.appliances ? "settings-appliances-error" : undefined}>
              {preferenceAppliances.map((appliance) => <button className={draft.appliances.includes(appliance.value) ? "is-selected" : ""} type="button" aria-pressed={draft.appliances.includes(appliance.value)} onClick={() => toggleAppliance(appliance.value)} key={appliance.value}><ApplianceIcon name={appliance.value} /><strong>{appliance.label}</strong><small>{draft.appliances.includes(appliance.value) ? "Обрано" : "Не обрано"}</small></button>)}
            </div>
            {validationAttempted && errors.appliances && <p className="field-error" id="settings-appliances-error" role="alert">{errors.appliances}</p>}
            <div className="settings-form-grid">
              <InputField ref={budgetRef} label="Бюджет на день, грн" inputClassName={validationAttempted && errors.budget ? "has-error" : ""} type="number" min="1" max="100000" value={draft.budgetPerDay} error={validationAttempted ? errors.budget : undefined} errorId="settings-budget-error" onChange={(event) => update("budgetPerDay", parseNumberInputValue(event.target.value))} />
              <div><span className="settings-label">Кількість порцій</span><div className="settings-stepper"><button type="button" aria-label="Зменшити кількість порцій" onClick={() => update("servings", Math.max(1, draft.servings - 1))}><AppIcon name="minus" /></button><strong aria-live="polite" aria-atomic="true"><span data-motion-counter style={{ display: "inline-block" }}>{draft.servings}</span> порції</strong><button type="button" aria-label="Збільшити кількість порцій" onClick={() => update("servings", Math.min(12, draft.servings + 1))}><AppIcon name="plus" /></button></div></div>
              <fieldset className="settings-time-fieldset"><legend>Максимальний час</legend><MotionChoices className="cooking-time-options" value={String(draft.maxCookingMinutes)}>{timeOptions.map((option) => <button className={`choice-button${draft.maxCookingMinutes === option.value ? " is-selected" : ""}${"fullWidth" in option ? " cooking-time-option-wide" : ""}`} type="button" aria-pressed={draft.maxCookingMinutes === option.value} onClick={() => update("maxCookingMinutes", option.value)} key={option.value}>{option.label}</button>)}</MotionChoices></fieldset>
            </div>
          </section>

          <section className="secondary-card settings-section">
            <div className="card-heading"><h2>Харчова ціль</h2><span>Розділ 02</span></div>
            <fieldset><legend>Ціль раціону</legend><MotionChoices className="settings-choice-grid goals" value={draft.goal}>{preferenceGoals.map((item) => <button className={draft.goal === item.value ? "is-selected" : ""} type="button" aria-pressed={draft.goal === item.value} onClick={() => update("goal", item.value)} key={item.value}><strong>{item.label}</strong><small>{item.value === "lose_weight" ? "Помірний дефіцит" : item.value === "maintain" ? "Стабільний баланс" : "Більше енергії"}</small></button>)}</MotionChoices></fieldset>
            <Link className="profile-settings-link" to={routes.profile}><AppIcon name="user" size={17} /> Власні параметри: вік, зріст, вага <AppIcon name="arrow-right" size={17} /></Link>
          </section>

          <section className="secondary-card settings-section">
            <div className="card-heading"><h2>Алергії та харчові обмеження</h2><span>Розділ 03</span></div>
            <fieldset><legend>Виключити алергени й непереносимості</legend><div className="allergen-chips">{allergenOptions.map((item) => <button className={draft.allergens.includes(item.value) ? "is-selected" : ""} type="button" aria-pressed={draft.allergens.includes(item.value)} onClick={() => toggleAllergen(item.value)} key={item.value}>{item.label}</button>)}</div></fieldset>
            <div className="exclusion-input"><span>Не хочу їсти</span><div>{draft.exclusions.map((item) => <button type="button" onClick={() => update("exclusions", draft.exclusions.filter((value) => value !== item))} key={item} aria-label={`Прибрати ${item}`}>{item} <AppIcon name="close" /></button>)}<input aria-label="Додати небажаний інгредієнт" value={newExclusion} maxLength={40} aria-invalid={Boolean(exclusionError)} aria-describedby={exclusionError ? "exclusion-error" : undefined} onChange={(event) => { setNewExclusion(event.target.value); setExclusionError(""); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addExclusion(); } }} placeholder="Додати інгредієнт" /><button className="exclusion-add-button" type="button" onClick={addExclusion}><AppIcon name="plus" size={16} /> Додати</button></div>{exclusionError && <small className="validation-message" id="exclusion-error" role="alert">{exclusionError}</small>}</div>
            <div className="settings-safety-note"><strong>Попередження про безпеку</strong><span>Cooksi враховує вибрані обмеження, але склад фабричних продуктів потрібно повторно перевіряти на упаковці.</span></div>
          </section>
        </div>

        <aside className="settings-aside">
          <section className="secondary-card"><p className="eyebrow">Активний профіль</p><h2>{draft.isDemoProfile ? "Demo-профіль" : "Ваші параметри"}</h2><p>{draft.ageYears} років · {draft.heightCm} см · {draft.weightKg} кг</p><ButtonLink variant="secondary" fullWidth to={routes.profile}>Редагувати параметри</ButtonLink></section>
          <SilpoConnectionCard />
          <section className="secondary-card privacy-card"><h2>Приватність та дані</h2><ul><li>Точна адреса не зберігається.</li><li>Поживність є приблизною оцінкою.</li><li>Зовнішні дії потребують підтвердження.</li></ul></section>
          <section className="settings-save-card"><p>Зміни зберігаються у вашому профілі після підтвердження.</p><Button fullWidth disabled={saving} onClick={() => void saveSettings()}><AppIcon name="save" /> {saving ? "Зберігаємо…" : preferences.data?.status === "missing" ? "Створити профіль" : "Зберегти налаштування"}</Button><Button variant="text" fullWidth onClick={() => { setDraft(settingsDraft(preferences.data?.status === "ready" ? preferences.data.profile : initialProfile)); setSaveError(""); }}>Скасувати зміни</Button></section>
        </aside>
      </div>
    </main>
  );
}
