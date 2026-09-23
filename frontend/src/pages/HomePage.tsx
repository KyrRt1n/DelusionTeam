import { useState } from "react";
import { useNavigate } from "react-router-dom";

import heroImage from "../../../design/stitch/cooksi-v1/appetizing_overhead_or_45_degree_angle_food_photography_of_cooked_chicken/screen.png";
import { routes } from "../app/routes.js";

const features = [
  { icon: "₴", title: "Під ваш бюджет і техніку", description: "Враховуємо суму, час і прилади, які є на вашій кухні." },
  { icon: "✓", title: "Фактична вартість упаковок", description: "Показуємо, скільки коштує весь список продуктів, а не лише порції." },
  { icon: "✦", title: "Обмеження під контролем", description: "Прибираємо небажані інгредієнти та пояснюємо кожну заміну." },
] as const;

export default function HomePage() {
  const navigate = useNavigate();
  const [notice, setNotice] = useState("");

  return (
    <main id="top">
      <section className="hero" id="create" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow">Розумний помічник для домашнього меню</p>
          <h1 id="hero-title">Що приготувати сьогодні?</h1>
          <p className="hero-lead">Складіть реалістичний план харчування з урахуванням бюджету, кухонної техніки та ваших уподобань.</p>
          <div className="hero-actions">
            <button className="primary-button" type="button" onClick={() => navigate(routes.store)}>Підібрати страви <span aria-hidden="true">→</span></button>
            <button className="secondary-button" type="button" onClick={() => setNotice("Збережені плани з’являться після першого підбору.")}>Переглянути останні плани</button>
          </div>
          <p className="action-notice" aria-live="polite">{notice}</p>
        </div>

        <div className="hero-visual" aria-label="Приклад готової домашньої страви">
          <img src={heroImage} alt="Курка з овочами та зеленню на світлій тарілці" />
          <div className="budget-card"><span className="budget-icon" aria-hidden="true">✓</span><span><strong>Бюджет враховано</strong><small>Без прихованої вартості упаковок</small></span></div>
        </div>
      </section>

      <section className="features" aria-label="Переваги Cooksi">
        {features.map((feature) => (
          <article className="feature-card" key={feature.title}>
            <span className="feature-icon" aria-hidden="true">{feature.icon}</span>
            <div><h2>{feature.title}</h2><p>{feature.description}</p></div>
          </article>
        ))}
      </section>
    </main>
  );
}
