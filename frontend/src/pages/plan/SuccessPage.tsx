import { AppIcon } from "../../components/ui/AppIcon.js";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { ButtonLink } from "../../components/ui/Button.js";
import { formatMoney, omeletteProducts, omeletteTotal } from "../../features/mealPlan/demoData.js";
import { useMealPlan, type DemoCartId } from "../../features/mealPlan/MealPlanProvider.js";

export default function SuccessPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [notice, setNotice] = useState("");
  const { confirmedCartId, products, setShowPartial, showPartial, startNewPlan, total } = useMealPlan();
  const isOmelette = searchParams.get("dish") === "omelette";
  const cartId: DemoCartId = isOmelette ? "omelette" : "chicken";
  const cartPath = `${routes.cart}${isOmelette ? "?dish=omelette" : ""}`;
  const displayProducts = isOmelette ? omeletteProducts : products;
  const displayTotal = isOmelette ? omeletteTotal : total;
  const paidProducts = displayProducts.filter((product) => product.price > 0);
  const visibleProducts = showPartial ? paidProducts.slice(0, -1) : paidProducts;
  const partialTotal = visibleProducts.reduce((sum, product) => sum + product.price, 0);

  if (confirmedCartId !== cartId) {
    return (
      <main className="completion-flow-root" id="top">
        <section className="completion-screen success-screen" aria-labelledby="success-title">
          <div className="success-hero">
            <span className="success-icon" aria-hidden="true"><AppIcon name="warning" /></span>
            <p className="eyebrow">Safe-Write перевірка</p>
            <h1 id="success-title">Спочатку підтвердіть demo-кошик</h1>
            <p>Перевірте товари, кількість та обмеження перед переходом до демонстраційного результату.</p>
            <ButtonLink to={cartPath}>Повернутися до перевірки кошика</ButtonLink>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="completion-flow-root" id="top">
      <section className={`completion-screen success-screen${showPartial ? " is-partial" : ""}`} aria-labelledby="success-title">
        <div className="success-hero">
          <span className="success-icon" aria-hidden="true"><AppIcon name={showPartial ? "warning" : "check"} /></span>
          <p className="eyebrow">Демо-стан відповіді backend</p>
          <h1 id="success-title">{showPartial ? "Додано не всі товари" : "Товари додано до кошика"}</h1>
          <p>{showPartial ? "Один товар не вдалося додати. Інші позиції залишилися у демонстраційному кошику." : "Так виглядатиме підтвердження після успішної відповіді зовнішнього сервісу."}</p>
        </div>

        <div className="success-layout">
          <div className="success-summary">
            <div className="success-total"><span><small>Сума до сплати</small><strong>{formatMoney(showPartial ? partialTotal : displayTotal)}</strong></span><em>{showPartial ? `${visibleProducts.length} з ${paidProducts.length} товарів` : `${paidProducts.length} товари`}</em></div>
            <div className="store-summary"><span className="product-icon" aria-hidden="true"><AppIcon name="pin" /></span><span><strong>Пункт отримання</strong><small>Сільпо · Голосіївський район · Самовивіз</small></span></div>
          {showPartial && <div className="partial-warning"><strong>Не додано: {paidProducts.at(-1)?.name}</strong><span>Demo-причина: товар став недоступним. Оберіть інший готовий варіант страви.</span><button type="button" onClick={() => navigate(routes.results)}>Переглянути інші варіанти</button></div>}
            <h2 className="section-title">Склад demo-відповіді</h2>
            {visibleProducts.map((product) => <div className="success-product" key={product.name}><span className="product-icon" aria-hidden="true"><AppIcon name={product.icon} /></span><span><strong>{product.name}</strong><small>{product.meta.split(" · ")[0]}</small></span><b>{formatMoney(product.price)}</b></div>)}
          </div>

          <aside className="success-actions">
            <div className="external-action-note"><strong>Це лише frontend-візуалізація</strong><span>Реальний статус, ідентифікатор кошика та повідомлення валідації мають прийти з backend.</span></div>
            <ButtonLink fullWidth to={cartPath}><AppIcon name="cart" /> Переглянути demo-кошик</ButtonLink>
            <ButtonLink variant="secondary" fullWidth to={routes.plans}><AppIcon name="plans" /> Перейти до моїх планів</ButtonLink>
            <ButtonLink variant="text" to={routes.store} onClick={startNewPlan}><AppIcon name="plus" /> Створити новий план</ButtonLink>
            <button className="state-preview-button" type="button" onClick={() => { setShowPartial(!showPartial); setNotice(""); }}>{showPartial ? "Показати повний успіх" : "Показати частковий успіх"}</button>
            <p className="action-notice" aria-live="polite">{notice}</p>
          </aside>
        </div>
      </section>
    </main>
  );
}
