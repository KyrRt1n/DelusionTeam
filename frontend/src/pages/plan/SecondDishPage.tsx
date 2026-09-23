import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import omeletteImage from "../../../../design/stitch/cooksi-v1/appetizing_warm_lunch_bowl_with_fluffy_omelette_canned_tuna_fresh_greens_cherry/screen.png";
import { routes } from "../../app/routes.js";
import { formatMoney, omeletteProducts, omeletteRecipeSteps } from "../../features/mealPlan/demoData.js";

export default function SecondDishPage() {
  const navigate = useNavigate();
  const [notice, setNotice] = useState("");

  return (
    <main className="secondary-page second-dish-page" id="top">
      <div className="saved-detail-topline"><Link to={routes.results}>← До варіантів вечері</Link><span>Економний demo-варіант · 20 хв</span></div>
      <div className="second-dish-layout">
        <div className="second-dish-main">
          <section className="secondary-card second-dish-hero">
            <div className="detail-badges"><span>Економний варіант</span><span>20 хв</span><span>Плита</span><span>2 порції</span></div>
            <h1>Омлет з тунцем та зеленню</h1>
            <p>Швидка демонстраційна вечеря з яйцями, тунцем, свіжою зеленню та томатами.</p>
            <img src={omeletteImage} alt="Омлет з тунцем, зеленню та свіжими овочами" />
            <div className="why-card"><strong>Чому ця страва підходить</strong><span>Готується приблизно за 20 хвилин на плиті та вкладається у вибраний demo-бюджет.</span></div>
          </section>

          <section className="secondary-card"><div className="card-heading"><h2>Інгредієнти та товари</h2><span>6 позицій</span></div><div className="second-products">{omeletteProducts.map((product) => <article key={product.name}><span className="product-icon" aria-hidden="true">{product.icon}</span><span><strong>{product.name}</strong><small>{product.meta}</small></span><b>{formatMoney(product.price)}</b>{product.price > 0 && <button type="button" onClick={() => setNotice(`Demo-заміни для «${product.name}» з’являться після підключення каталогу.`)}>Замінити</button>}</article>)}</div><p className="action-notice" aria-live="polite">{notice}</p></section>

          <section className="secondary-card"><div className="card-heading"><h2>Покрокове приготування</h2><span>5 кроків</span></div><ol className="saved-recipe">{omeletteRecipeSteps.map(([title, description], index) => <li key={title}><span>{index + 1}</span><div><strong>{title}</strong><p>{description}</p></div></li>)}</ol></section>
        </div>

        <aside className="second-dish-aside">
          <section className="secondary-card cost-card"><div className="card-heading"><h2>Підсумок витрат</h2><span>Demo-каталог</span></div><dl><div><dt>Фактична вартість</dt><dd>198,70 грн</dd></div><div><dt>Бюджет</dt><dd>250,00 грн</dd></div><div><dt>Залишок</dt><dd>51,30 грн</dd></div></dl><button className="primary-button full-button" type="button" onClick={() => navigate(`${routes.cart}?dish=omelette`)}>Переглянути demo-кошик</button><Link className="secondary-button full-button" to={routes.plans}>Зберегти план у «Мої плани»</Link></section>
          <section className="secondary-card"><div className="card-heading"><h2>Харчова цінність</h2><span>На 1 порцію*</span></div><div className="saved-nutrition"><span><strong>≈ 510</strong><small>ккал</small></span><span><strong>35 г</strong><small>білки</small></span><span><strong>24 г</strong><small>жири</small></span><span><strong>18 г</strong><small>вуглеводи</small></span></div><p className="source-note">* Орієнтовна demo-оцінка, не медична рекомендація.</p></section>
          <section className="allergen-warning"><strong>Алергени: яйця та риба</strong><span>Перед реальною покупкою склад консервованого тунця та інших продуктів потрібно перевірити повторно.</span></section>
          <button className="secondary-button full-button" type="button" onClick={() => navigate(routes.results)}>Спробувати іншу страву</button>
        </aside>
      </div>
    </main>
  );
}
