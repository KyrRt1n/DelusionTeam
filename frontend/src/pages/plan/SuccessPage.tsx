import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { formatMoney } from "../../features/mealPlan/demoData.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import "../../completion.css";

export default function SuccessPage() {
  const navigate = useNavigate();
  const [notice, setNotice] = useState("");
  const { products, setShowPartial, showPartial, total } = useMealPlan();

  return (
    <main className="completion-flow-root" id="top">
      <section className={`completion-screen success-screen${showPartial ? " is-partial" : ""}`} aria-labelledby="success-title">
        <div className="success-hero">
          <span className="success-icon" aria-hidden="true">{showPartial ? "!" : "✓"}</span>
          <p className="eyebrow">Демо-стан відповіді backend</p>
          <h1 id="success-title">{showPartial ? "Додано не всі товари" : "Товари додано до кошика"}</h1>
          <p>{showPartial ? "Один товар не вдалося додати. Інші позиції залишилися у демонстраційному кошику." : "Так виглядатиме підтвердження після успішної відповіді зовнішнього сервісу."}</p>
        </div>

        <div className="success-layout">
          <div className="success-summary">
            <div className="success-total"><span><small>Сума до сплати</small><strong>{formatMoney(showPartial ? total - 54.9 : total)}</strong></span><em>{showPartial ? "2 з 3 товарів" : "3 товари"}</em></div>
            <div className="store-summary"><span className="product-icon" aria-hidden="true">⌖</span><span><strong>Пункт отримання</strong><small>Сільпо · Голосіївський район · Самовивіз</small></span></div>
            {showPartial && <div className="partial-warning"><strong>Не додано: овочева суміш</strong><span>Demo-причина: товар став недоступним. Поверніться до кошика та оберіть заміну.</span><button type="button" onClick={() => navigate(routes.cart)}>Повернутися до кошика</button></div>}
            <h2 className="section-title">Склад demo-відповіді</h2>
            {products.slice(0, showPartial ? 2 : 3).map((product) => <div className="success-product" key={product.name}><span className="product-icon" aria-hidden="true">{product.icon}</span><span><strong>{product.name}</strong><small>{product.meta.split(" · ")[0]}</small></span><b>{formatMoney(product.price)}</b></div>)}
          </div>

          <aside className="success-actions">
            <div className="external-action-note"><strong>Це лише frontend-візуалізація</strong><span>Реальний статус, ідентифікатор кошика та повідомлення валідації мають прийти з backend.</span></div>
            <button className="primary-button full-button" type="button" onClick={() => setNotice("У demo немає посилання на зовнішній кошик.")}>Відкрити demo-кошик</button>
            <button className="secondary-button full-button" type="button" onClick={() => setNotice("Збереження плану підключимо до backend пізніше.")}>Зберегти план</button>
            <button className="text-button" type="button" onClick={() => navigate(routes.store)}>Створити новий план</button>
            <button className="state-preview-button" type="button" onClick={() => { setShowPartial(!showPartial); setNotice(""); }}>{showPartial ? "Показати повний успіх" : "Показати частковий успіх"}</button>
            <p className="action-notice" aria-live="polite">{notice}</p>
          </aside>
        </div>
      </section>
    </main>
  );
}
