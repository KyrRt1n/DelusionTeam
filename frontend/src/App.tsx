import { useState } from "react";

import heroImage from "../../design/stitch/cooksi-v1/appetizing_overhead_or_45_degree_angle_food_photography_of_cooked_chicken/screen.png";
import DemoFlow from "./DemoFlow.js";

const features = [
  {
    icon: "₴",
    title: "Під ваш бюджет і техніку",
    description: "Враховуємо суму, час і прилади, які є на вашій кухні.",
  },
  {
    icon: "✓",
    title: "Фактична вартість упаковок",
    description: "Показуємо, скільки коштує весь список продуктів, а не лише порції.",
  },
  {
    icon: "✦",
    title: "Обмеження під контролем",
    description: "Прибираємо небажані інгредієнти та пояснюємо кожну заміну.",
  },
] as const;

export default function App() {
  const [page, setPage] = useState<"home" | "flow">("home");
  const [notice, setNotice] = useState("");

  return (
    <div className="app-shell">
      <header className="site-header">
        <button className="brand brand-button" type="button" onClick={() => setPage("home")} aria-label="Cooksi — на головну">
          <svg className="brand-mark" viewBox="0 0 48 48" aria-hidden="true">
            <path d="M14 11.5c7.8 0 15 4.3 18.8 11.2C26.2 24 20.6 28 18.2 34.2c-5.4-3.4-8.5-9.7-8-16.1.2-2.4 1.5-6.6 3.8-6.6Z" />
            <path d="M20 36.5c2.4-8 8.2-14.3 16-17.3" />
          </svg>
          <span>Cooksi</span>
        </button>

        <nav className="desktop-nav" aria-label="Основна навігація">
          <button className="nav-link nav-button nav-link-active" type="button" onClick={() => setPage("flow")}>Створити план</button>
          <button className="nav-link nav-button" type="button" onClick={() => setNotice("Збережені плани з’являться після першого підбору.")}>Мої плани</button>
          <button className="nav-link nav-button" type="button" onClick={() => setNotice("Налаштування профілю додамо наступним етапом.")}>Налаштування</button>
        </nav>

        <span className="catalog-badge">
          <span className="catalog-dot" aria-hidden="true" />
          Демо-каталог
        </span>
      </header>

      {page === "flow" ? (
        <DemoFlow onExit={() => setPage("home")} />
      ) : (
      <main id="top">
        <section className="hero" id="create" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow">Розумний помічник для домашнього меню</p>
            <h1 id="hero-title">Що приготувати сьогодні?</h1>
            <p className="hero-lead">
              Складіть реалістичний план харчування з урахуванням бюджету,
              кухонної техніки та ваших уподобань.
            </p>

            <div className="hero-actions">
              <button className="primary-button" type="button" onClick={() => setPage("flow")}>
                Підібрати страви
                <span aria-hidden="true">→</span>
              </button>
              <button className="secondary-button" type="button" onClick={() => setNotice("Збережені плани з’являться після першого підбору.")}>
                Переглянути останні плани
              </button>
            </div>

            <p className="action-notice" aria-live="polite">{notice}</p>
          </div>

          <div className="hero-visual" aria-label="Приклад готової домашньої страви">
            <img src={heroImage} alt="Курка з овочами та зеленню на світлій тарілці" />
            <div className="budget-card">
              <span className="budget-icon" aria-hidden="true">✓</span>
              <span><strong>Бюджет враховано</strong><small>Без прихованої вартості упаковок</small></span>
            </div>
          </div>
        </section>

        <section className="features" aria-label="Переваги Cooksi">
          {features.map((feature) => (
            <article className="feature-card" key={feature.title}>
              <span className="feature-icon" aria-hidden="true">{feature.icon}</span>
              <div>
                <h2>{feature.title}</h2>
                <p>{feature.description}</p>
              </div>
            </article>
          ))}
        </section>
      </main>
      )}

      <footer className="site-footer">
        <span>Cooksi</span>
        <span>Навчальний проєкт · 2026</span>
      </footer>
    </div>
  );
}
