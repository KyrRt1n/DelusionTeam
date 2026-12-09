import { AppIcon } from "../components/ui/AppIcon.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";

import { routes } from "../app/routes.js";
import { Button, ButtonLink } from "../components/ui/Button.js";
import { ApplianceIcon } from "../components/ui/ApplianceIcon.js";
import { InputField, parseNumberInputValue } from "../components/ui/InputField.js";
import { useSuccessToast } from "../components/ui/SuccessToastProvider.js";
import MotionChoices from "../components/ui/MotionChoices.js";
import { MAX_SERVINGS, normalizeCookingTimeLimit, timeOptions } from "../features/mealPlan/demoData.js";
import { servingsWord } from "../features/mealPlan/planFormat.js";
import { forgetSettingsDraft, hasUnsavedChanges, rememberSettingsDraft, restoreSettingsDraft } from "../features/preferences/settingsDraft.js";
import { allergenOptions, preferenceAppliances, preferenceGoals } from "../features/preferences/demoPreferences.js";
import { editableProfile, initialProfile, type ProfileUpdate } from "../features/preferences/preferencesClient.js";
import { usePreferences, useSavePreferences } from "../features/preferences/usePreferences.js";
import { validateExclusionCandidate, validatePreferences } from "../features/preferences/validation.js";
import PageSkeleton from "../components/ui/PageSkeleton.js";
import SignInButtons from "../components/auth/SignInButtons.js";
import SilpoConnectionCard from "../features/silpo/SilpoConnectionCard.js";
import { SILPO_CARD_ID } from "../features/silpo/catalogStatus.js";

function settingsDraft(profile: ProfileUpdate): ProfileUpdate {
  const draft = editableProfile(profile);
  return { ...draft, maxCookingMinutes: normalizeCookingTimeLimit(draft.maxCookingMinutes) };
}

export default function SettingsPage() {
  const preferences = usePreferences();
  const notifySuccess = useSuccessToast();
  const savePreferences = useSavePreferences();
  // The draft belongs to one profile version (its updatedAt): a new version (loaded or just saved) starts a new
  // draft, from edits left unsaved earlier in this tab for that same version when there are any.
  const [draftState, setDraftState] = useState<{ version: string | null; draft: ProfileUpdate; restored: boolean }>(
    () => ({ version: null, draft: settingsDraft(initialProfile), restored: false }),
  );
  const draft = draftState.draft;
  const restored = draftState.restored;
  const setDraft = (next: ProfileUpdate | ((current: ProfileUpdate) => ProfileUpdate)) =>
    setDraftState((state) => ({ ...state, draft: typeof next === "function" ? next(state.draft) : next }));
  const [newExclusion, setNewExclusion] = useState("");
  const [exclusionError, setExclusionError] = useState("");
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const appliancesRef = useRef<HTMLDivElement>(null);
  const budgetRef = useRef<HTMLInputElement>(null);
  const errors = validatePreferences({ appliances: draft.appliances, budget: draft.budgetPerDay });
  const loaded = preferences.data?.status === "ready" || preferences.data?.status === "missing";
  const saved = useMemo(
    () => settingsDraft(preferences.data?.status === "ready" ? preferences.data.profile : initialProfile),
    [preferences.data],
  );
  const version = preferences.data?.status === "ready" ? preferences.data.profile.updatedAt : "missing";
  const pendingExclusion = newExclusion.trim();
  // Derived during render (not in an effect), so the restored draft is in place before anything is stored.
  if (loaded && draftState.version !== version) {
    const kept = restoreSettingsDraft(version);
    const restore = kept !== null && hasUnsavedChanges(kept, saved);
    setDraftState({ version, draft: restore ? kept : saved, restored: restore });
  }
  const dirty = loaded && (hasUnsavedChanges(draft, saved) || pendingExclusion.length > 0);

  // The header catalog badge links here as /settings#silpo: bring the Silpo card into view.
  const { hash } = useLocation();
  useEffect(() => {
    if (hash !== `#${SILPO_CARD_ID}`) return;
    const frame = requestAnimationFrame(() => document.getElementById(SILPO_CARD_ID)?.scrollIntoView({ behavior: "smooth", block: "center" }));
    return () => cancelAnimationFrame(frame);
  }, [hash, preferences.data]);

  // Keep unsaved edits for this tab, so leaving the page does not throw them away.
  const draftVersion = draftState.version;
  useEffect(() => {
    if (draftVersion === null || draftVersion !== version) return;
    if (hasUnsavedChanges(draft, saved)) rememberSettingsDraft(version, draft);
    else forgetSettingsDraft();
  }, [draftVersion, draft, saved, version]);

  // Closing or reloading the tab with unsaved edits asks the browser to confirm.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const update = <Key extends keyof ProfileUpdate>(key: Key, value: ProfileUpdate[Key]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setSaveError("");
  };

  // Updates from the latest draft, so quick repeated clicks all count.
  const toggleIn = <Key extends "appliances" | "allergens">(key: Key, value: ProfileUpdate[Key][number]) => {
    setDraft((current) => {
      const list = current[key] as Array<ProfileUpdate[Key][number]>;
      return { ...current, [key]: list.includes(value) ? list.filter((item) => item !== value) : [...list, value] };
    });
    setSaveError("");
  };
  const toggleAppliance = (value: ProfileUpdate["appliances"][number]) => toggleIn("appliances", value);
  const toggleAllergen = (value: ProfileUpdate["allergens"][number]) => toggleIn("allergens", value);
  const changeServings = (delta: number) => {
    setDraft((current) => ({ ...current, servings: Math.min(MAX_SERVINGS, Math.max(1, current.servings + delta)) }));
    setSaveError("");
  };

  const addExclusion = () => {
    const value = newExclusion.trim();
    const error = validateExclusionCandidate(value, draft.exclusions);
    setExclusionError(error);
    if (error) return;

    update("exclusions", [...draft.exclusions, value]);
    setNewExclusion("");
  };

  const discardChanges = () => {
    setDraftState((state) => ({ ...state, draft: saved, restored: false }));
    setNewExclusion("");
    setExclusionError("");
    setSaveError("");
    forgetSettingsDraft();
  };

  const saveSettings = async () => {
    setValidationAttempted(true);
    setSaveError("");

    // A typed but not yet added "Не хочу їсти" item is part of what the user meant to save.
    let toSave = draft;
    if (pendingExclusion) {
      const error = validateExclusionCandidate(pendingExclusion, draft.exclusions);
      if (error) {
        setExclusionError(error);
        return;
      }
      toSave = { ...draft, exclusions: [...draft.exclusions, pendingExclusion] };
    }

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
      await savePreferences(toSave);
      setNewExclusion("");
      forgetSettingsDraft();
      notifySuccess("Налаштування збережено у вашому профілі.");
    } catch {
      setSaveError("Не вдалося зберегти налаштування. Спробуйте ще раз.");
    } finally {
      setSaving(false);
    }
  };

  if (preferences.isPending) return <PageSkeleton variant="settings" />;

  if (preferences.isError || preferences.data?.status === "unauthorized") {
    return (
      <main className="secondary-page settings-page" id="top">
        <div className="secondary-heading-row"><h1>Налаштування</h1></div>
        {preferences.isError
          ? (
            <section className="plans-empty" aria-labelledby="settings-error-title">
              <AppIcon name="warning" />
              <h2 id="settings-error-title">Не вдалося завантажити налаштування</h2>
              <p role="alert">Перевірте з'єднання й спробуйте ще раз.</p>
              <Button onClick={() => void preferences.refetch()}><AppIcon name="refresh" /> Спробувати ще раз</Button>
            </section>
          )
          : (
            <section className="plans-empty" aria-labelledby="settings-auth-title">
              <AppIcon name="user" />
              <h2 id="settings-auth-title">Потрібен вхід</h2>
              <p>Увійдіть через GitHub, щоб зберігати кухню, бюджет і обмеження.</p>
              <SignInButtons className="primary-button" withIcon />
            </section>
          )}
      </main>
    );
  }

  return (
    <main className="secondary-page settings-page" id="top">
      <div className="secondary-heading-row"><h1>Налаштування</h1></div>

      {preferences.data?.status === "missing" && <div className="info-callout" role="status"><strong>Профіль ще не створено.</strong> Перевірте значення й збережіть.</div>}
      {restored && <div className="info-callout" role="status"><strong>Відновлено незбережені зміни.</strong> Збережіть їх або скасуйте.</div>}
      {saveError && <div className="page-error" role="alert"><AppIcon name="warning" size={18} /> <span>{saveError}</span></div>}

      <div className="settings-layout">
        <div className="settings-main">
          <section className="secondary-card settings-section">
            <div className="card-heading"><h2>Кухня</h2></div>
            <div className="settings-choice-grid" ref={appliancesRef} tabIndex={-1} aria-describedby={validationAttempted && errors.appliances ? "settings-appliances-error" : undefined}>
              {preferenceAppliances.map((appliance) => <button className={draft.appliances.includes(appliance.value) ? "is-selected" : ""} type="button" aria-pressed={draft.appliances.includes(appliance.value)} onClick={() => toggleAppliance(appliance.value)} key={appliance.value}><ApplianceIcon name={appliance.value} /><strong>{appliance.label}</strong><small>{draft.appliances.includes(appliance.value) ? "Обрано" : "Не обрано"}</small></button>)}
            </div>
            {validationAttempted && errors.appliances && <p className="field-error" id="settings-appliances-error" role="alert">{errors.appliances}</p>}
            <div className="settings-form-grid">
              <InputField ref={budgetRef} label="Бюджет на день, грн" inputClassName={validationAttempted && errors.budget ? "has-error" : ""} type="number" min="1" max="100000" value={draft.budgetPerDay} error={validationAttempted ? errors.budget : undefined} errorId="settings-budget-error" onChange={(event) => update("budgetPerDay", parseNumberInputValue(event.target.value))} />
              <div className="settings-field"><span className="settings-label" id="settings-servings-label">Кількість порцій</span><div className="settings-stepper" role="group" aria-labelledby="settings-servings-label"><button type="button" aria-label="Зменшити кількість порцій" onClick={() => changeServings(-1)}><AppIcon name="minus" /></button><strong aria-live="polite" aria-atomic="true"><span className="settings-stepper-count" data-motion-counter>{draft.servings}</span> {servingsWord(draft.servings)}</strong><button type="button" aria-label="Збільшити кількість порцій" onClick={() => changeServings(1)}><AppIcon name="plus" /></button></div></div>
              <fieldset className="settings-time-fieldset"><legend>Максимальний час</legend><MotionChoices className="cooking-time-options" value={String(draft.maxCookingMinutes)}>{timeOptions.map((option) => <button className={`choice-button${draft.maxCookingMinutes === option.value ? " is-selected" : ""}${"fullWidth" in option ? " cooking-time-option-wide" : ""}`} type="button" aria-pressed={draft.maxCookingMinutes === option.value} onClick={() => update("maxCookingMinutes", option.value)} key={option.value}>{option.label}</button>)}</MotionChoices></fieldset>
            </div>
          </section>

          <section className="secondary-card settings-section">
            <div className="card-heading"><h2>Ціль і норма калорій</h2></div>
            <p className="settings-goal-summary">Ціль: <strong>{preferenceGoals.find((item) => item.value === draft.goal)?.label ?? "не обрано"}</strong>{draft.manualOverride ? " · власні калорії та БЖВ" : " · калорії та БЖВ рахуються за ціллю"}</p>
            <Link className="profile-settings-link" to={routes.profile}><AppIcon name="user" size={17} /> Ціль, вік, зріст, вага й розрахунок калорій <AppIcon name="arrow-right" size={17} /></Link>
            <div className="settings-safety-note"><span>Розрахунок калорій і БЖВ орієнтовний і не є медичною порадою.</span></div>
          </section>

          <section className="secondary-card settings-section">
            <div className="card-heading"><h2>Алергії та обмеження</h2></div>
            <fieldset><legend>Виключити алергени й непереносимості</legend><div className="allergen-chips">{allergenOptions.map((item) => <button className={draft.allergens.includes(item.value) ? "is-selected" : ""} type="button" aria-pressed={draft.allergens.includes(item.value)} onClick={() => toggleAllergen(item.value)} key={item.value}>{item.label}</button>)}</div></fieldset>
            <div className="exclusion-input"><span>Не хочу їсти</span><div>{draft.exclusions.map((item) => <button type="button" onClick={() => update("exclusions", draft.exclusions.filter((value) => value !== item))} key={item} aria-label={`Прибрати ${item}`}>{item} <AppIcon name="close" /></button>)}<input aria-label="Додати небажаний інгредієнт" value={newExclusion} maxLength={40} aria-invalid={Boolean(exclusionError)} aria-describedby={exclusionError ? "exclusion-error" : undefined} onChange={(event) => { setNewExclusion(event.target.value); setExclusionError(""); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addExclusion(); } }} placeholder="Додати інгредієнт" /><button className="exclusion-add-button" type="button" onClick={addExclusion}><AppIcon name="plus" size={16} /> Додати</button></div>{exclusionError && <small className="validation-message" id="exclusion-error" role="alert">{exclusionError}</small>}</div>
            <div className="settings-safety-note"><span>Склад готових продуктів перевіряйте на упаковці. Cooksi не є медичним сервісом.</span></div>
          </section>
        </div>

        <aside className="settings-aside">
          <section className="secondary-card"><h2>{draft.isDemoProfile ? "Демо-профіль" : "Ваші параметри"}</h2><p>{draft.ageYears} років · {draft.heightCm} см · {draft.weightKg} кг</p>{draft.manualOverride && <p>Власна ціль: {draft.manualOverride.kcal} ккал · білки {draft.manualOverride.proteinG} г · жири {draft.manualOverride.fatG} г · вуглеводи {draft.manualOverride.carbsG} г</p>}<ButtonLink variant="secondary" fullWidth to={routes.profile}>Редагувати параметри</ButtonLink></section>
          <SilpoConnectionCard />
          <section className="settings-save-card"><p className={`settings-save-status${dirty ? " is-dirty" : ""}`} role="status">{dirty ? "Є незбережені зміни" : "Усі зміни збережено"}</p><Button fullWidth disabled={saving || (preferences.data?.status === "ready" && !dirty)} onClick={() => void saveSettings()}><AppIcon name="save" /> {saving ? "Зберігаємо…" : preferences.data?.status === "missing" ? "Створити профіль" : "Зберегти налаштування"}</Button><Button variant="text" fullWidth disabled={!dirty} onClick={discardChanges}>Скасувати зміни</Button></section>
        </aside>
      </div>
    </main>
  );
}
