import { AppIcon } from "../../components/ui/AppIcon.js";
import { useNavigate, useSearchParams } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { Button, ButtonLink } from "../../components/ui/Button.js";
import BudgetSummary from "../../components/mealPlan/BudgetSummary.js";
import { demoStore, formatMoney, omeletteProducts, omeletteTotal } from "../../features/mealPlan/demoData.js";
import { useMealPlan, type DemoCartId } from "../../features/mealPlan/MealPlanProvider.js";

export default function CartReviewPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { confirmedCartId, form, products, setCartConfirmed, total } = useMealPlan();
  const isOmelette = searchParams.get("dish") === "omelette";
  const cartId: DemoCartId = isOmelette ? "omelette" : "chicken";
  const confirmed = confirmedCartId === cartId;
  const displayProducts = isOmelette ? omeletteProducts : products;
  const displayTotal = isOmelette ? omeletteTotal : total;

  return (
    <main className="completion-flow-root" id="top">
      <section className="completion-screen cart-screen" aria-labelledby="cart-title">
        <ButtonLink variant="text" className="completion-back" to={isOmelette ? routes.secondDish : routes.dish}><AppIcon name="arrow-left" /> Повернутися до страви</ButtonLink>
        <div className="completion-heading">
          <h1 id="cart-title">Приклад списку покупок</h1>
          <p>Кількість упаковок і сума для страви на дві порції. Ціни умовні.</p>
        </div>

        <div className="cart-layout">
          <div className="cart-main">
            <div className="store-summary"><span className="product-icon" aria-hidden="true"><AppIcon name="pin" /></span><span><strong>{demoStore.name}</strong><small>{demoStore.meta}</small></span><em>Демо-каталог</em></div>
            <div className="allergen-warning"><strong>Перевірте етикетки перед покупкою</strong><span>Склад товарів залежить від виробника.</span></div>

            <h2 className="section-title">Товари для страви</h2>
            <div className="cart-products">
              {displayProducts.map((product) => (
                <article className="cart-product" key={product.name}>
                  <span className="product-icon" aria-hidden="true"><AppIcon name={product.icon} /></span>
                  <span><strong>{product.name}</strong><small>{product.meta}</small></span>
                  <b>{formatMoney(product.price)}</b>
                </article>
              ))}
            </div>
          </div>

          <aside className="cart-confirmation">
            <h2>Розрахунок вартості</h2>
            <BudgetSummary budget={form.budget} total={displayTotal} />
            <label className="confirmation-checkbox"><input type="checkbox" checked={confirmed} onChange={(event) => setCartConfirmed(cartId, event.target.checked)} /><span>Я перевірив товари, кількість і обмеження</span></label>
            <Button fullWidth disabled={!confirmed} onClick={() => navigate(`${routes.success}${isOmelette ? "?dish=omelette" : ""}`)}><AppIcon name="check" /> Показати demo-підтвердження</Button>
            <p className="button-help">Товари залишаться у цьому прикладі.</p>
          </aside>
        </div>
      </section>
    </main>
  );
}
