import { useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { formatMoney } from "../../features/mealPlan/demoData.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import "../../completion.css";

export default function CartReviewPage() {
  const navigate = useNavigate();
  const { confirmed, products, remaining, replacementApplied, setConfirmed, total } = useMealPlan();

  return (
    <main className="completion-flow-root" id="top">
      <section className="completion-screen cart-screen" aria-labelledby="cart-title">
        <button className="text-button completion-back" type="button" onClick={() => navigate(routes.dish)}>← Повернутися до страви</button>
        <div className="completion-heading">
          <p className="eyebrow">Фінальна frontend-перевірка</p>
          <h1 id="cart-title">Перевірте кошик</h1>
          <p>Перегляньте демонстраційний список. Жодних змін у зовнішньому кошику цей прототип не виконує.</p>
        </div>

        <div className="cart-layout">
          <div className="cart-main">
            <div className="store-summary"><span className="product-icon" aria-hidden="true">⌖</span><span><strong>Сільпо · Самовивіз</strong><small>Вибраний demo-магазин · Голосіївський район</small></span><em>Демо-каталог</em></div>
            <div className="allergen-warning"><strong>Перевірте етикетки перед покупкою</strong><span>Backend має повторно перевірити склад. Непідтверджений товар не можна вважати безпечним за замовчуванням.</span></div>

            <h2 className="section-title">Товари до замовлення</h2>
            <div className="cart-products">
              {products.map((product, index) => (
                <article className="cart-product" key={product.name}>
                  <span className="product-icon" aria-hidden="true">{product.icon}</span>
                  <span><strong>{product.name}</strong><small>{product.meta}</small>{index === 0 && replacementApplied && <em>Заміна збережена</em>}</span>
                  <b>{formatMoney(product.price)}</b>
                </article>
              ))}
            </div>
          </div>

          <aside className="cart-confirmation">
            <h2>Розрахунок вартості</h2>
            <dl className="price-summary">
              <div><dt>Товари</dt><dd>{formatMoney(total)}</dd></div>
              <div><dt>Бюджет</dt><dd>250,00 грн</dd></div>
              <div className="price-summary-total"><dt>Залишок</dt><dd>{formatMoney(remaining)}</dd></div>
            </dl>
            <div className="external-action-note"><strong>Майбутня зовнішня дія</strong><span>У робочій версії після підтвердження backend передасть перевірені позиції до зовнішнього кошика.</span></div>
            <label className="confirmation-checkbox"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span>Я перевірив товари, кількість і обмеження</span></label>
            <button className="primary-button full-button" type="button" disabled={!confirmed} onClick={() => navigate(routes.success)}>Показати demo-підтвердження</button>
            <p className="button-help">Кнопка лише відкриє наступний екран інтерфейсу.</p>
          </aside>
        </div>
      </section>
    </main>
  );
}
