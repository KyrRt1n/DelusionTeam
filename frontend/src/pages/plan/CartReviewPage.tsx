import { useNavigate, useSearchParams } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { Button, ButtonLink } from "../../components/ui/Button.js";
import { formatMoney, omeletteProducts } from "../../features/mealPlan/demoData.js";
import { useMealPlan, type DemoCartId } from "../../features/mealPlan/MealPlanProvider.js";
import "../../completion.css";

export default function CartReviewPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { confirmedCartId, products, remaining, replacementApplied, selectedStore, setCartConfirmed, total } = useMealPlan();
  const isOmelette = searchParams.get("dish") === "omelette";
  const cartId: DemoCartId = isOmelette ? "omelette" : "chicken";
  const confirmed = confirmedCartId === cartId;
  const displayProducts = isOmelette ? omeletteProducts : products;
  const displayTotal = isOmelette ? 198.7 : total;
  const displayRemaining = isOmelette ? 51.3 : remaining;

  return (
    <main className="completion-flow-root" id="top">
      <section className="completion-screen cart-screen" aria-labelledby="cart-title">
        <ButtonLink variant="text" className="completion-back" to={isOmelette ? routes.secondDish : routes.dish}>← Повернутися до страви</ButtonLink>
        <div className="completion-heading">
          <p className="eyebrow">Фінальна frontend-перевірка</p>
          <h1 id="cart-title">Перевірте кошик</h1>
          <p>Перегляньте демонстраційний список. Жодних змін у зовнішньому кошику цей прототип не виконує.</p>
        </div>

        <div className="cart-layout">
          <div className="cart-main">
            <div className="store-summary"><span className="product-icon" aria-hidden="true">⌖</span><span><strong>{selectedStore.name}</strong><small>{selectedStore.meta}</small></span><em>Демо-каталог</em></div>
            <div className="allergen-warning"><strong>Перевірте етикетки перед покупкою</strong><span>Backend має повторно перевірити склад. Непідтверджений товар не можна вважати безпечним за замовчуванням.</span></div>

            <h2 className="section-title">Товари до замовлення</h2>
            <div className="cart-products">
              {displayProducts.map((product, index) => (
                <article className="cart-product" key={product.name}>
                  <span className="product-icon" aria-hidden="true">{product.icon}</span>
                  <span><strong>{product.name}</strong><small>{product.meta}</small>{!isOmelette && index === 0 && replacementApplied && <em>Заміна збережена</em>}</span>
                  <b>{formatMoney(product.price)}</b>
                </article>
              ))}
            </div>
          </div>

          <aside className="cart-confirmation">
            <h2>Розрахунок вартості</h2>
            <dl className="price-summary">
              <div><dt>Товари</dt><dd>{formatMoney(displayTotal)}</dd></div>
              <div><dt>Бюджет</dt><dd>250,00 грн</dd></div>
              <div className="price-summary-total"><dt>Залишок</dt><dd>{formatMoney(displayRemaining)}</dd></div>
            </dl>
            <div className="external-action-note"><strong>Майбутня зовнішня дія</strong><span>У робочій версії після підтвердження backend передасть перевірені позиції до зовнішнього кошика.</span></div>
            <label className="confirmation-checkbox"><input type="checkbox" checked={confirmed} onChange={(event) => setCartConfirmed(cartId, event.target.checked)} /><span>Я перевірив товари, кількість і обмеження</span></label>
            <Button fullWidth disabled={!confirmed} onClick={() => navigate(`${routes.success}${isOmelette ? "?dish=omelette" : ""}`)}>Показати demo-підтвердження</Button>
            <p className="button-help">Кнопка лише відкриє наступний екран інтерфейсу.</p>
          </aside>
        </div>
      </section>
    </main>
  );
}
