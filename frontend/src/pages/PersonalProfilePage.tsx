import { AppIcon } from "../components/ui/AppIcon.js";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { routes } from "../app/routes.js";
import AccountAvatarSettings from "../features/avatar/AccountAvatarSettings.js";
import { Button, ButtonLink } from "../components/ui/Button.js";
import { InputField, parseNumberInputValue } from "../components/ui/InputField.js";
import { activityOptions, preferenceGoals, profileSexOptions } from "../features/preferences/demoPreferences.js";
import { presetProfile, PROFILE_PRESETS, type ProfilePresetKey } from "../features/preferences/profilePresets.js";
import { editableProfile, initialProfile, type NutritionTarget, type ProfileUpdate } from "../features/preferences/preferencesClient.js";
import { useNutritionTarget, usePreferences, useSavePreferences } from "../features/preferences/usePreferences.js";
import MotionChoices from "../components/ui/MotionChoices.js";
import { kcalFromMacros, NUTRITION_OVERRIDE_LIMITS, validateNutritionOverride, validateProfile, type NutritionOverrideValues } from "../features/preferences/validation.js";

/** Starting values when the user switches to manual targets (the AC-US-3.5-01 example day). */
const DEFAULT_OVERRIDE: NutritionOverrideValues = { kcal: 2000, proteinG: 120, fatG: 60, carbsG: 245 };
const OVERRIDE_FIELDS: Array<keyof NutritionOverrideValues> = ["kcal", "proteinG", "fatG", "carbsG"];
const OVERRIDE_LABELS: Record<keyof NutritionOverrideValues, string> = { kcal: "Калорії, ккал на день", proteinG: "Білки, г", fatG: "Жири, г", carbsG: "Вуглеводи, г" };
import PageSkeleton from "../components/ui/PageSkeleton.js";
import SignInButtons from "../components/auth/SignInButtons.js";

const GOAL_HINTS: Record<ProfileUpdate["goal"], string> = { lose_weight: "Помірний дефіцит калорій", maintain: "Стабільний баланс", gain_muscle: "Більше енергії й білка" };
const kcal = (value: number) => `${Math.round(value).toLocaleString("uk-UA")} ккал`;
const grams = (value: number) => `${Math.round(value)} г`;

/** What the backend computed from the draft: BMR → TDEE (activity) → goal adjustment → macros. */
export function GoalTargetBreakdown({ target, goalLabel }: { target: NutritionTarget; goalLabel: string }) {
  // One decimal: the goal modifiers are ±12.5% / −17.5% (COOKBOOK_CONSTRAINTS.md §1.4).
  const change = Math.round((target.targetKcal / target.tdeeKcal - 1) * 1000) / 10;
  const percent = Math.abs(change).toLocaleString("uk-UA", { maximumFractionDigits: 1 });
  return (
    <div className="goal-target" aria-live="polite">
      <p className="goal-target-total"><strong>{kcal(target.targetKcal)}</strong> на день</p>
      <dl className="goal-target-macros">
        <div><dt>Білки</dt><dd>{grams(target.targetProteinG)}</dd></div>
        <div><dt>Жири</dt><dd>{grams(target.targetFatG)}</dd></div>
        <div><dt>Вуглеводи</dt><dd>{grams(target.targetCarbsG)}</dd></div>
      </dl>
      <ol className="goal-target-steps">
        <li>Базовий обмін (BMR) за статтю, віком, зростом і вагою: {kcal(target.bmrKcal)}</li>
        <li>З урахуванням активності (TDEE): {kcal(target.tdeeKcal)}</li>
        <li>Ціль «{goalLabel}»: {change === 0 ? "без змін" : `${change > 0 ? "+" : "−"}${percent}%`} → {kcal(target.targetKcal)}; білки 27,5%, жири 27,5%, вуглеводи 45% калорій</li>
      </ol>
    </div>
  );
}

export default function PersonalProfilePage() {
  const preferences = usePreferences();
  const savePreferences = useSavePreferences();
  const [profile, setProfile] = useState<ProfileUpdate>(
    preferences.data?.status === "ready" ? editableProfile(preferences.data.profile) : initialProfile,
  );
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [appliedPreset, setAppliedPreset] = useState<string | null>(null);
  const ageRef = useRef<HTMLInputElement>(null);
  const heightRef = useRef<HTMLInputElement>(null);
  const weightRef = useRef<HTMLInputElement>(null);
  const errors = validateProfile({ age: profile.ageYears, height: profile.heightCm, weight: profile.weightKg });
  const override = profile.manualOverride;
  const overrideErrors = override ? validateNutritionOverride(override) : {};
  const firstOverrideError = OVERRIDE_FIELDS.find((key) => overrideErrors[key]);
  const macroKcal = override ? kcalFromMacros(override) : 0;
  const macrosDisagree = override !== null && !firstOverrideError && Math.abs(macroKcal - override.kcal) > override.kcal * 0.1;
  // Always the goal-based target, so manual mode can show it for comparison.
  const goalTarget = useNutritionTarget({ ...profile, manualOverride: null }, Object.keys(errors).length === 0);
  const goalLabel = preferenceGoals.find((item) => item.value === profile.goal)?.label ?? "";

  useEffect(() => {
    if (preferences.data?.status === "ready") setProfile(editableProfile(preferences.data.profile));
    if (preferences.data?.status === "missing") setProfile(initialProfile);
  }, [preferences.data]);

  const update = <Key extends "ageYears" | "sex" | "heightCm" | "weightKg" | "activityLevel" | "goal">(key: Key, value: ProfileUpdate[Key]) => {
    setProfile((current) => ({ ...current, [key]: value, isDemoProfile: false }));
    setSaved(false);
    setSaveError("");
  };

  const applyPreset = (key: ProfilePresetKey) => {
    setProfile(presetProfile(key));
    setAppliedPreset(PROFILE_PRESETS.find((preset) => preset.key === key)?.label ?? null);
    setValidationAttempted(false);
    setSaved(false);
    setSaveError("");
  };

  const updateOverride = (next: NutritionOverrideValues | null) => {
    setProfile((current) => ({ ...current, manualOverride: next }));
    setSaved(false);
    setSaveError("");
  };

  const saveProfile = async () => {
    setValidationAttempted(true);
    setSaved(false);
    setSaveError("");

    if (errors.age) return ageRef.current?.focus();
    if (errors.height) return heightRef.current?.focus();
    if (errors.weight) return weightRef.current?.focus();
    if (firstOverrideError) return document.getElementById(`profile-override-${firstOverrideError}`)?.focus();
    setSaving(true);
    try {
      await savePreferences(profile);
      setSaved(true);
    } catch {
      setSaveError("Не вдалося зберегти параметри. Спробуйте ще раз.");
    } finally {
      setSaving(false);
    }
  };

  if (preferences.isPending) return <PageSkeleton variant="profile" />;

  if (preferences.isError || preferences.data?.status === "unauthorized") {
    return (
      <main className="secondary-page profile-page" id="top">
        <div className="secondary-heading-row"><h1>Особисті параметри</h1></div>
        {preferences.isError
          ? (
            <section className="plans-empty" aria-labelledby="profile-error-title">
              <AppIcon name="warning" />
              <h2 id="profile-error-title">Не вдалося завантажити профіль</h2>
              <p role="alert">Перевірте з'єднання й спробуйте ще раз.</p>
              <Button onClick={() => void preferences.refetch()}><AppIcon name="refresh" /> Спробувати ще раз</Button>
            </section>
          )
          : (
            <section className="plans-empty" aria-labelledby="profile-auth-title">
              <AppIcon name="user" />
              <h2 id="profile-auth-title">Потрібен вхід</h2>
              <p>Увійдіть через GitHub, щоб зберегти вік, зріст, вагу й ціль харчування.</p>
              <SignInButtons className="primary-button" withIcon />
            </section>
          )}
      </main>
    );
  }

  return (
    <main className="secondary-page profile-page" id="top">
      <Link className="back-link" to={routes.settings}><AppIcon name="arrow-left" /> До налаштувань</Link>
      <div className="secondary-heading-row"><h1>Особисті параметри</h1></div>
      <div className="profile-stack">
        <AccountAvatarSettings />
        <section className="secondary-card profile-presets" aria-labelledby="profile-presets-title">
          <h2 id="profile-presets-title">Швидке заповнення</h2>
          <p>Підставте готовий профіль, а потім змініть що потрібно. Заповнюються параметри, ціль, кухня, бюджет, порції, час і обмеження.</p>
          <div className="profile-presets-options">
            {PROFILE_PRESETS.map((preset) => (
              <button type="button" className={`profile-preset${appliedPreset === preset.label ? " is-selected" : ""}`} key={preset.key} onClick={() => applyPreset(preset.key)}>
                <strong>{preset.label}</strong><small>{preset.summary}</small>
              </button>
            ))}
          </div>
          {appliedPreset && <p className="info-callout" role="status">Заповнено як «{appliedPreset}». Перевірте значення й натисніть «Зберегти параметри».</p>}
        </section>
        {preferences.data?.status === "missing" && <div className="info-callout" role="status">Перевірте значення й збережіть профіль.</div>}
        {saved && <div className="success-banner" role="status">Параметри збережено у вашому профілі.</div>}
        {saveError && <div className="page-error" role="alert"><AppIcon name="warning" size={18} /> <span>{saveError}</span></div>}

        <div className="profile-layout">
          <form className="secondary-card profile-form" noValidate onSubmit={(event) => { event.preventDefault(); void saveProfile(); }}>
            <InputField ref={ageRef} label="Вік, років" inputClassName={validationAttempted && errors.age ? "has-error" : ""} type="number" min="14" max="100" step="1" required value={profile.ageYears} error={validationAttempted ? errors.age : undefined} errorId="profile-age-error" onChange={(event) => update("ageYears", parseNumberInputValue(event.target.value))} />
            <fieldset><legend>Стать</legend><MotionChoices className="profile-segments" value={profile.sex}>{profileSexOptions.map((option) => <button className={profile.sex === option.value ? "is-selected" : ""} type="button" aria-pressed={profile.sex === option.value} onClick={() => update("sex", option.value)} key={option.value}>{option.label}</button>)}</MotionChoices></fieldset>
            <div className="profile-two-columns">
              <InputField ref={heightRef} label="Зріст, см" inputClassName={validationAttempted && errors.height ? "has-error" : ""} type="number" min="100" max="250" required value={profile.heightCm} error={validationAttempted ? errors.height : undefined} errorId="profile-height-error" onChange={(event) => update("heightCm", parseNumberInputValue(event.target.value))} />
              <InputField ref={weightRef} label="Вага, кг" inputClassName={validationAttempted && errors.weight ? "has-error" : ""} type="number" min="30" max="300" required value={profile.weightKg} error={validationAttempted ? errors.weight : undefined} errorId="profile-weight-error" onChange={(event) => update("weightKg", parseNumberInputValue(event.target.value))} />
            </div>
            <fieldset><legend>Рівень фізичної активності</legend><MotionChoices className="activity-options" value={profile.activityLevel}>{activityOptions.map((option) => <button className={profile.activityLevel === option.value ? "is-selected" : ""} type="button" aria-pressed={profile.activityLevel === option.value} onClick={() => update("activityLevel", option.value)} key={option.value}><strong>{option.label}</strong><small>{option.value === "sedentary" ? "Переважно сидячий день" : option.value === "moderate" ? "3–5 тренувань на тиждень" : option.value === "very_high" ? "Фізична робота та тренування" : "Рух протягом тижня"}</small></button>)}</MotionChoices></fieldset>
            <fieldset><legend>Ціль харчування</legend><MotionChoices className="settings-choice-grid goals" value={profile.goal}>{preferenceGoals.map((item) => <button className={profile.goal === item.value ? "is-selected" : ""} type="button" aria-pressed={profile.goal === item.value} onClick={() => update("goal", item.value)} key={item.value}><strong>{item.label}</strong><small>{GOAL_HINTS[item.value]}</small></button>)}</MotionChoices></fieldset>
            <fieldset className="nutrition-override">
              <legend>Добова ціль калорій і БЖВ</legend>
              <MotionChoices className="profile-segments" value={override ? "manual" : "goal"}>
                <button className={override ? "" : "is-selected"} type="button" aria-pressed={!override} onClick={() => updateOverride(null)}>Розрахувати за ціллю</button>
                <button className={override ? "is-selected" : ""} type="button" aria-pressed={Boolean(override)} onClick={() => updateOverride(override ?? DEFAULT_OVERRIDE)}>Власні значення</button>
              </MotionChoices>
              {override
                ? <>
                    <div className="profile-two-columns">
                      {OVERRIDE_FIELDS.map((key) => {
                        const limits = NUTRITION_OVERRIDE_LIMITS[key];
                        return <InputField key={key} id={`profile-override-${key}`} label={OVERRIDE_LABELS[key]} inputClassName={validationAttempted && overrideErrors[key] ? "has-error" : ""} type="number" min={limits.min} max={limits.max} step="1" required value={override[key]} error={validationAttempted ? overrideErrors[key] : undefined} errorId={`profile-override-${key}-error`} onChange={(event) => updateOverride({ ...override, [key]: parseNumberInputValue(event.target.value) })} />;
                      })}
                    </div>
                    <p className="field-help">Cooksi підбиратиме меню під ці значення замість розрахунку за віком, вагою й ціллю.{macrosDisagree ? ` За вказаними БЖВ виходить приблизно ${macroKcal} ккал, перевірте значення.` : ""}{goalTarget.data ? ` За ціллю «${goalLabel}» вийшло б ${kcal(goalTarget.data.targetKcal)}.` : ""}</p>
                  </>
                : Object.keys(errors).length > 0
                  ? <p className="field-help">Виправте вік, зріст або вагу, щоб побачити розрахунок.</p>
                  : goalTarget.data
                    ? <GoalTargetBreakdown target={goalTarget.data} goalLabel={goalLabel} />
                    : goalTarget.isError
                      ? <p className="field-error" role="alert">Не вдалося розрахувати норму. <Button variant="text" onClick={() => void goalTarget.refetch()}>Спробувати ще раз</Button></p>
                      : <p className="field-help" role="status">Рахуємо норму калорій…</p>}
            </fieldset>
            <div className="profile-actions"><Button type="submit" disabled={saving}><AppIcon name="save" /> {saving ? "Зберігаємо…" : preferences.data?.status === "missing" ? "Створити профіль" : "Зберегти параметри"}</Button><ButtonLink variant="secondary" to={routes.settings}>Назад до налаштувань</ButtonLink></div>
          </form>

          <p className="important-note"><span>Розрахунки орієнтовні й не є медичною порадою.</span></p>
        </div>
      </div>
    </main>
  );
}
