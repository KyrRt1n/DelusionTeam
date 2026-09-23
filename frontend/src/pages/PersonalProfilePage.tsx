import { useRef, useState } from "react";
import { Link } from "react-router-dom";

import { routes } from "../app/routes.js";
import type { ActivityLevel, ProfileSex } from "../features/preferences/demoPreferences.js";
import { validateProfile } from "../features/preferences/validation.js";

type ProfileValues = { age: number; sex: ProfileSex; height: number; weight: number; activity: ActivityLevel; calories: number | "" };

const demoProfile: ProfileValues = { age: 25, sex: "Не вказувати", height: 180, weight: 73, activity: "Помірна", calories: "" };

export default function PersonalProfilePage() {
  const [profile, setProfile] = useState<ProfileValues>(demoProfile);
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [saved, setSaved] = useState(false);
  const ageRef = useRef<HTMLInputElement>(null);
  const heightRef = useRef<HTMLInputElement>(null);
  const weightRef = useRef<HTMLInputElement>(null);
  const caloriesRef = useRef<HTMLInputElement>(null);
  const errors = validateProfile(profile);
  const update = <Key extends keyof ProfileValues>(key: Key, value: ProfileValues[Key]) => {
    setProfile((current) => ({ ...current, [key]: value }));
    setSaved(false);
  };

  const saveProfile = () => {
    setValidationAttempted(true);
    setSaved(false);

    if (errors.age) return ageRef.current?.focus();
    if (errors.height) return heightRef.current?.focus();
    if (errors.weight) return weightRef.current?.focus();
    if (errors.calories) return caloriesRef.current?.focus();

    setSaved(true);
  };

  return (
    <main className="secondary-page profile-page" id="top">
      <Link className="back-link" to={routes.settings}>← До налаштувань</Link>
      <div className="profile-heading"><p className="eyebrow">Профіль користувача</p><h1>Особисті параметри</h1><p>Ці дані допомагають приблизно оцінити розмір порції. Вони не замінюють консультацію лікаря або дієтолога.</p></div>
      {saved && <div className="success-banner" role="status">Параметри збережено у frontend-demo.</div>}

      <div className="profile-layout">
        <form className="secondary-card profile-form" noValidate onSubmit={(event) => { event.preventDefault(); saveProfile(); }}>
          <label>Вік, років<input ref={ageRef} className={validationAttempted && errors.age ? "has-error" : ""} type="number" min="14" max="100" step="1" required value={profile.age} aria-invalid={Boolean(validationAttempted && errors.age)} aria-describedby={validationAttempted && errors.age ? "profile-age-error" : undefined} onChange={(event) => update("age", Number(event.target.value))} />{validationAttempted && errors.age && <small className="validation-message" id="profile-age-error" role="alert">{errors.age}</small>}</label>
          <fieldset><legend>Стать</legend><div className="profile-segments">{(["Жінка", "Чоловік", "Не вказувати"] as ProfileSex[]).map((value) => <button className={profile.sex === value ? "is-selected" : ""} type="button" onClick={() => update("sex", value)} key={value}>{value}</button>)}</div></fieldset>
          <div className="profile-two-columns">
            <label>Зріст, см<input ref={heightRef} className={validationAttempted && errors.height ? "has-error" : ""} type="number" min="100" max="250" required value={profile.height} aria-invalid={Boolean(validationAttempted && errors.height)} aria-describedby={validationAttempted && errors.height ? "profile-height-error" : undefined} onChange={(event) => update("height", Number(event.target.value))} />{validationAttempted && errors.height && <small className="validation-message" id="profile-height-error" role="alert">{errors.height}</small>}</label>
            <label>Вага, кг<input ref={weightRef} className={validationAttempted && errors.weight ? "has-error" : ""} type="number" min="30" max="300" required value={profile.weight} aria-invalid={Boolean(validationAttempted && errors.weight)} aria-describedby={validationAttempted && errors.weight ? "profile-weight-error" : undefined} onChange={(event) => update("weight", Number(event.target.value))} />{validationAttempted && errors.weight && <small className="validation-message" id="profile-weight-error" role="alert">{errors.weight}</small>}</label>
          </div>
          <fieldset><legend>Рівень фізичної активності</legend><div className="activity-options">{(["Низька", "Помірна", "Висока"] as ActivityLevel[]).map((value) => <button className={profile.activity === value ? "is-selected" : ""} type="button" onClick={() => update("activity", value)} key={value}><strong>{value}</strong><small>{value === "Низька" ? "Переважно сидячий день" : value === "Помірна" ? "Прогулянки або 1–3 тренування" : "Регулярні інтенсивні навантаження"}</small></button>)}</div></fieldset>
          <label>Бажана калорійність на день <em>Необов’язково</em><input ref={caloriesRef} className={validationAttempted && errors.calories ? "has-error" : ""} type="number" min="1" value={profile.calories} aria-invalid={Boolean(validationAttempted && errors.calories)} aria-describedby={validationAttempted && errors.calories ? "profile-calories-error" : undefined} onChange={(event) => update("calories", event.target.value ? Number(event.target.value) : "")} placeholder="Наприклад, 2100" />{validationAttempted && errors.calories && <small className="validation-message" id="profile-calories-error" role="alert">{errors.calories}</small>}</label>
          <div className="profile-actions"><button className="primary-button" type="submit">Зберегти параметри</button><button className="secondary-button" type="button" onClick={() => { setProfile(demoProfile); setValidationAttempted(false); setSaved(false); }}>Використати demo-профіль</button><Link className="text-button" to={routes.settings}>Скасувати</Link></div>
        </form>

        <aside className="profile-aside">
          <section className="important-note"><strong>Важливе застереження</strong><span>Розрахунки поживності в Cooksi мають орієнтовний характер і не є медичними фактами або планом лікування.</span></section>
          <section className="secondary-card"><h2>Як використовуються дані</h2><ul><li>Для приблизного розміру порцій.</li><li>Для порівняння demo-варіантів.</li><li>Без автоматичного медичного висновку.</li></ul></section>
          <section className="secondary-card validation-preview"><h2>Приклад валідації</h2><p>Якщо значення виходить за допустимий UI-діапазон, поле отримує пояснення і збереження не підтверджується.</p><button className="text-button" type="button" onClick={() => { setProfile((current) => ({ ...current, age: 12 })); setValidationAttempted(true); setSaved(false); ageRef.current?.focus(); }}>Показати помилку віку</button></section>
        </aside>
      </div>
    </main>
  );
}
