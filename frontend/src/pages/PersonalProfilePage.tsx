import { AppIcon } from "../components/ui/AppIcon.js";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { routes } from "../app/routes.js";
import AccountAvatarSettings from "../features/avatar/AccountAvatarSettings.js";
import { Button, ButtonLink } from "../components/ui/Button.js";
import { InputField, parseNumberInputValue } from "../components/ui/InputField.js";
import { activityOptions, profileSexOptions } from "../features/preferences/demoPreferences.js";
import { editableProfile, initialProfile, type ProfileUpdate } from "../features/preferences/preferencesClient.js";
import { usePreferences, useSavePreferences } from "../features/preferences/usePreferences.js";
import MotionChoices from "../components/ui/MotionChoices.js";
import { validateProfile } from "../features/preferences/validation.js";
import PageSkeleton from "../components/ui/PageSkeleton.js";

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
  const ageRef = useRef<HTMLInputElement>(null);
  const heightRef = useRef<HTMLInputElement>(null);
  const weightRef = useRef<HTMLInputElement>(null);
  const errors = validateProfile({ age: profile.ageYears, height: profile.heightCm, weight: profile.weightKg });

  useEffect(() => {
    if (preferences.data?.status === "ready") setProfile(editableProfile(preferences.data.profile));
    if (preferences.data?.status === "missing") setProfile(initialProfile);
  }, [preferences.data]);

  const update = <Key extends "ageYears" | "sex" | "heightCm" | "weightKg" | "activityLevel">(key: Key, value: ProfileUpdate[Key]) => {
    setProfile((current) => ({ ...current, [key]: value, isDemoProfile: false }));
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
    return <main className="secondary-page profile-page" id="top"><h1>Особисті параметри</h1>
      {preferences.isError && <div role="alert">Не вдалося завантажити профіль. <Button onClick={() => void preferences.refetch()}><AppIcon name="refresh" /> Спробувати ще раз</Button></div>}
      {preferences.data?.status === "unauthorized" && <p role="status">Спочатку увійдіть через GitHub. Якщо профілю ще немає, кнопка його створення зʼявиться після входу. Для входу потрібен налаштований GitHub OAuth на сервері.</p>}
    </main>;
  }

  return (
    <main className="secondary-page profile-page" id="top">
      <Link className="back-link" to={routes.settings}><AppIcon name="arrow-left" /> До налаштувань</Link>
      <div className="profile-heading"><p className="eyebrow">Профіль користувача</p><h1>Особисті параметри</h1><p>Ці дані допомагають приблизно оцінити розмір порції. Вони не замінюють консультацію лікаря або дієтолога.</p></div>
      <AccountAvatarSettings />
      {preferences.data?.status === "missing" && <div className="info-callout" role="status">Це ваш перший профіль. Перевірте початкові demo-значення перед збереженням.</div>}
      {saved && <div className="success-banner" role="status">Параметри збережено у вашому профілі.</div>}
      {saveError && <div className="field-error" role="alert">{saveError}</div>}

      <div className="profile-layout">
        <form className="secondary-card profile-form" noValidate onSubmit={(event) => { event.preventDefault(); void saveProfile(); }}>
          <InputField ref={ageRef} label="Вік, років" inputClassName={validationAttempted && errors.age ? "has-error" : ""} type="number" min="14" max="100" step="1" required value={profile.ageYears} error={validationAttempted ? errors.age : undefined} errorId="profile-age-error" onChange={(event) => update("ageYears", parseNumberInputValue(event.target.value))} />
          <fieldset><legend>Стать</legend><MotionChoices className="profile-segments" value={profile.sex}>{profileSexOptions.map((option) => <button className={profile.sex === option.value ? "is-selected" : ""} type="button" aria-pressed={profile.sex === option.value} onClick={() => update("sex", option.value)} key={option.value}>{option.label}</button>)}</MotionChoices></fieldset>
          <div className="profile-two-columns">
            <InputField ref={heightRef} label="Зріст, см" inputClassName={validationAttempted && errors.height ? "has-error" : ""} type="number" min="100" max="250" required value={profile.heightCm} error={validationAttempted ? errors.height : undefined} errorId="profile-height-error" onChange={(event) => update("heightCm", parseNumberInputValue(event.target.value))} />
            <InputField ref={weightRef} label="Вага, кг" inputClassName={validationAttempted && errors.weight ? "has-error" : ""} type="number" min="30" max="300" required value={profile.weightKg} error={validationAttempted ? errors.weight : undefined} errorId="profile-weight-error" onChange={(event) => update("weightKg", parseNumberInputValue(event.target.value))} />
          </div>
          <fieldset><legend>Рівень фізичної активності</legend><MotionChoices className="activity-options" value={profile.activityLevel}>{activityOptions.map((option) => <button className={profile.activityLevel === option.value ? "is-selected" : ""} type="button" aria-pressed={profile.activityLevel === option.value} onClick={() => update("activityLevel", option.value)} key={option.value}><strong>{option.label}</strong><small>{option.value === "sedentary" ? "Переважно сидячий день" : option.value === "moderate" ? "3–5 тренувань на тиждень" : option.value === "very_high" ? "Фізична робота та тренування" : "Рух протягом тижня"}</small></button>)}</MotionChoices></fieldset>
          <div className="profile-actions"><Button type="submit" disabled={saving}><AppIcon name="save" /> {saving ? "Зберігаємо…" : preferences.data?.status === "missing" ? "Створити профіль" : "Зберегти параметри"}</Button><Button variant="secondary" onClick={() => { setProfile((current) => ({ ...current, sex: initialProfile.sex, ageYears: initialProfile.ageYears, heightCm: initialProfile.heightCm, weightKg: initialProfile.weightKg, targetWeightKg: null, activityLevel: initialProfile.activityLevel, goal: initialProfile.goal, manualOverride: null, isDemoProfile: true })); setValidationAttempted(false); setSaved(false); setSaveError(""); }}><AppIcon name="catalog" /> Використати demo-профіль</Button><ButtonLink variant="secondary" to={routes.settings}>Скасувати зміни</ButtonLink></div>
        </form>

        <aside className="profile-aside">
          <section className="important-note"><strong>Важливе застереження</strong><span>Розрахунки поживності в Cooksi мають орієнтовний характер і не є медичними фактами або планом лікування.</span></section>
          <section className="secondary-card"><h2>Як використовуються дані</h2><ul><li>Для приблизного розміру порцій.</li><li>Для порівняння demo-варіантів.</li><li>Без автоматичного медичного висновку.</li></ul></section>
          <section className="secondary-card validation-preview"><h2>Приклад валідації</h2><p>Якщо значення виходить за допустимий UI-діапазон, поле отримує пояснення і збереження не підтверджується.</p><Button variant="text" onClick={() => { setProfile((current) => ({ ...current, ageYears: 12 })); setValidationAttempted(true); setSaved(false); ageRef.current?.focus(); }}>Показати помилку віку</Button></section>
        </aside>
      </div>
    </main>
  );
}
