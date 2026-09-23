import { useState } from "react";
import { Link } from "react-router-dom";

import { routes } from "../app/routes.js";
import type { ActivityLevel, ProfileSex } from "../features/preferences/demoPreferences.js";

type ProfileValues = { age: number; sex: ProfileSex; height: number; weight: number; activity: ActivityLevel; calories: number | "" };

const demoProfile: ProfileValues = { age: 25, sex: "Не вказувати", height: 180, weight: 73, activity: "Помірна", calories: "" };

export default function PersonalProfilePage() {
  const [profile, setProfile] = useState<ProfileValues>(demoProfile);
  const [submitted, setSubmitted] = useState(false);
  const errors = {
    age: profile.age < 14 || profile.age > 100 ? "Вкажіть вік від 14 до 100 років" : "",
    height: profile.height < 100 || profile.height > 250 ? "Вкажіть зріст від 100 до 250 см" : "",
    weight: profile.weight < 30 || profile.weight > 300 ? "Вкажіть вагу від 30 до 300 кг" : "",
  };
  const hasErrors = Object.values(errors).some(Boolean);
  const update = <Key extends keyof ProfileValues>(key: Key, value: ProfileValues[Key]) => setProfile((current) => ({ ...current, [key]: value }));

  return (
    <main className="secondary-page profile-page" id="top">
      <Link className="back-link" to={routes.settings}>← До налаштувань</Link>
      <div className="profile-heading"><p className="eyebrow">Профіль користувача</p><h1>Особисті параметри</h1><p>Ці дані допомагають приблизно оцінити розмір порції. Вони не замінюють консультацію лікаря або дієтолога.</p></div>
      {submitted && !hasErrors && <div className="success-banner" role="status">Параметри збережено у frontend-demo.</div>}

      <div className="profile-layout">
        <form className="secondary-card profile-form" onSubmit={(event) => { event.preventDefault(); setSubmitted(true); }}>
          <label>Вік, років<input className={submitted && errors.age ? "has-error" : ""} type="number" value={profile.age} onChange={(event) => update("age", Number(event.target.value))} />{submitted && errors.age && <small className="validation-message">{errors.age}</small>}</label>
          <fieldset><legend>Стать</legend><div className="profile-segments">{(["Жінка", "Чоловік", "Не вказувати"] as ProfileSex[]).map((value) => <button className={profile.sex === value ? "is-selected" : ""} type="button" onClick={() => update("sex", value)} key={value}>{value}</button>)}</div></fieldset>
          <div className="profile-two-columns">
            <label>Зріст, см<input className={submitted && errors.height ? "has-error" : ""} type="number" value={profile.height} onChange={(event) => update("height", Number(event.target.value))} />{submitted && errors.height && <small className="validation-message">{errors.height}</small>}</label>
            <label>Вага, кг<input className={submitted && errors.weight ? "has-error" : ""} type="number" value={profile.weight} onChange={(event) => update("weight", Number(event.target.value))} />{submitted && errors.weight && <small className="validation-message">{errors.weight}</small>}</label>
          </div>
          <fieldset><legend>Рівень фізичної активності</legend><div className="activity-options">{(["Низька", "Помірна", "Висока"] as ActivityLevel[]).map((value) => <button className={profile.activity === value ? "is-selected" : ""} type="button" onClick={() => update("activity", value)} key={value}><strong>{value}</strong><small>{value === "Низька" ? "Переважно сидячий день" : value === "Помірна" ? "Прогулянки або 1–3 тренування" : "Регулярні інтенсивні навантаження"}</small></button>)}</div></fieldset>
          <label>Бажана калорійність на день <em>Необов’язково</em><input type="number" value={profile.calories} onChange={(event) => update("calories", event.target.value ? Number(event.target.value) : "")} placeholder="Наприклад, 2100" /></label>
          <div className="profile-actions"><button className="primary-button" type="submit">Зберегти параметри</button><button className="secondary-button" type="button" onClick={() => { setProfile(demoProfile); setSubmitted(false); }}>Використати demo-профіль</button><Link className="text-button" to={routes.settings}>Скасувати</Link></div>
        </form>

        <aside className="profile-aside">
          <section className="important-note"><strong>Важливе застереження</strong><span>Розрахунки поживності в Cooksi мають орієнтовний характер і не є медичними фактами або планом лікування.</span></section>
          <section className="secondary-card"><h2>Як використовуються дані</h2><ul><li>Для приблизного розміру порцій.</li><li>Для порівняння demo-варіантів.</li><li>Без автоматичного медичного висновку.</li></ul></section>
          <section className="secondary-card validation-preview"><h2>Приклад валідації</h2><p>Якщо значення виходить за допустимий UI-діапазон, поле отримує пояснення і збереження не підтверджується.</p><button className="text-button" type="button" onClick={() => { setProfile((current) => ({ ...current, age: 12 })); setSubmitted(true); }}>Показати помилку віку</button></section>
        </aside>
      </div>
    </main>
  );
}
