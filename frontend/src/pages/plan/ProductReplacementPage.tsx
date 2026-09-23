import { useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { alternatives, formatMoney } from "../../features/mealPlan/demoData.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import "../../completion.css";

export default function ProductReplacementPage() {
  const navigate = useNavigate();
  const { applyReplacement, selectedAlternative, selectedAlternativeId, setSelectedAlternativeId } = useMealPlan();

  return (
    <main className="completion-flow-root" id="top">
      <section className="replacement-screen" aria-labelledby="replacement-title">
        <div className="replacement-panel">
          <button className="replacement-close" type="button" aria-label="Закрити вибір заміни" onClick={() => navigate(routes.dish)}>×</button>
          <p className="eyebrow">Порівняння demo-товарів</p>
          <h1 id="replacement-title">Оберіть заміну</h1>
          <p className="completion-lead">Порівняйте альтернативи за ціною, розміром упаковки та доступними даними.</p>

          <article className="current-product">
            <span className="product-icon" aria-hidden="true">▤</span>
            <span><small>Поточний товар</small><strong>Філе куряче охолоджене</strong><p>500 г · потрібно 400 г · 119,50 грн</p></span>
            <em>Доступність не підтверджена у demo</em>
          </article>

          <h2 className="section-title">Доступні альтернативи</h2>
          <div className="alternatives-grid" role="radiogroup" aria-label="Альтернативні товари">
            {alternatives.map((alternative) => {
              const selected = selectedAlternativeId === alternative.id;
              return (
                <button className={`alternative-card${selected ? " is-selected" : ""}`} type="button" role="radio" aria-checked={selected} onClick={() => setSelectedAlternativeId(alternative.id)} key={alternative.id}>
                  <span className="alternative-status">{alternative.note}</span>
                  <span className="alternative-visual" aria-hidden="true">{alternative.id === "turkey" ? "🍗" : alternative.id === "thigh" ? "🥩" : "🌿"}</span>
                  <strong>{alternative.name}</strong>
                  <small>{alternative.pack}</small>
                  <span className="alternative-meta"><em>{alternative.protein}</em><b>{formatMoney(alternative.price)}</b></span>
                </button>
              );
            })}
          </div>

          <div className="replacement-actions">
            <button className="text-button" type="button" onClick={() => navigate(routes.dish)}>Залишити початковий товар</button>
            <button className="primary-button" type="button" onClick={() => { applyReplacement(); navigate(routes.dish); }}>Застосувати заміну · {formatMoney(selectedAlternative.price)}</button>
          </div>
        </div>
      </section>
    </main>
  );
}
