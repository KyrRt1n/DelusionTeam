import { AppIcon } from "../../components/ui/AppIcon.js";
import { useState } from "react";
import DishLink from "../../components/ui/DishLink.js";

import omeletteImage from "../../assets/images/tuna-omelette.webp";
import { routes } from "../../app/routes.js";
import BudgetMeter from "../../components/mealPlan/BudgetMeter.js";
import DishPhoto from "../../components/mealPlan/DishPhoto.js";
import MobileDishActions from "../../components/mealPlan/MobileDishActions.js";
import { ButtonLink } from "../../components/ui/Button.js";
import { demoServings, formatMoney, omeletteProducts, omeletteRecipeSteps, omeletteTotal } from "../../features/mealPlan/demoData.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";

export default function SecondDishPage() {
  const [notice, setNotice] = useState("");
  const { form } = useMealPlan();
  const isOverBudget = form.budget < omeletteTotal;
  const budgetDifference = Math.abs(form.budget - omeletteTotal);

  return (
    <main className="secondary-page second-dish-page dish-with-mobile-actions" id="top">
      <div className="saved-detail-topline"><DishLink variant="text" to={routes.results}><AppIcon name="arrow-left" /> До варіантів вечері</DishLink><span>Економний demo-варіант · 20 хв</span></div>
      <div className="second-dish-layout">
        <div className="second-dish-main">
          <section className="secondary-card second-dish-hero">
            <div className="detail-badges"><span>Економний варіант</span></div>
            <h1>Омлет з тунцем та зеленню</h1>
            <p>Швидка демонстраційна вечеря з яйцями, тунцем, свіжою зеленню та томатами.</p>
            <DishPhoto dish="omelette" className="second-dish-photo" src={omeletteImage} alt="Омлет з тунцем, зеленню та свіжими овочами" badges={["20 хв", "Плита", `${demoServings} порції`]} />
            <div className="why-card" role={isOverBudget ? "status" : undefined}><strong>{isOverBudget ? "Демо-приклад не вкладається у вибраний бюджет" : "Чому ця страва підходить"}</strong><span>{isOverBudget ? `Для цього фіксованого demo-набору не вистачає ${formatMoney(budgetDifference)}.` : "Готується приблизно за 20 хвилин на плиті та вкладається у вибраний demo-бюджет."}</span></div>
          </section>

          <section className="secondary-card"><div className="card-heading"><h2>Інгредієнти та товари</h2><span>6 позицій</span></div><div className="second-products">{omeletteProducts.map((product) => <article key={product.name}><span className="product-icon" aria-hidden="true"><AppIcon name={product.icon} /></span><span><strong>{product.name}</strong><small>{product.meta}</small></span><b>{formatMoney(product.price)}</b>{product.price > 0 && <button type="button" onClick={() => setNotice(`Demo-заміни для «${product.name}» з’являться після підключення каталогу.`)}>Замінити</button>}</article>)}</div><p className="action-notice" aria-live="polite">{notice}</p></section>

          <section className="secondary-card"><div className="card-heading"><h2>Покрокове приготування</h2><span>5 кроків</span></div><ol className="saved-recipe">{omeletteRecipeSteps.map(([title, description], index) => <li key={title}><span>{index + 1}</span><div><strong>{title}</strong><p>{description}</p></div></li>)}</ol></section>
        </div>

        <aside className="second-dish-aside">
          <section className="secondary-card cost-card"><div className="card-heading"><h2>Підсумок витрат</h2><span>Demo-каталог</span></div><BudgetMeter budget={form.budget} total={omeletteTotal} /><dl><div><dt>Фактична вартість</dt><dd>{formatMoney(omeletteTotal)}</dd></div><div><dt>Бюджет</dt><dd>{formatMoney(form.budget)}</dd></div><div><dt>{isOverBudget ? "Не вистачає" : "Залишок"}</dt><dd><span data-motion-counter>{formatMoney(budgetDifference)}</span></dd></div></dl><ButtonLink className="dish-desktop-cart-action" fullWidth to={`${routes.cart}?dish=omelette`}><AppIcon name="cart" /> Переглянути demo-кошик</ButtonLink><ButtonLink variant="secondary" fullWidth to={routes.plans}><AppIcon name="plans" /> Переглянути у «Моїх планах»</ButtonLink></section>
          <section className="secondary-card"><div className="card-heading"><h2>Харчова цінність</h2><span>На 1 порцію*</span></div><div className="saved-nutrition"><span><strong>≈ 510</strong><small>ккал</small></span><span><strong>35 г</strong><small>білки</small></span><span><strong>24 г</strong><small>жири</small></span><span><strong>18 г</strong><small>вуглеводи</small></span></div><p className="source-note">* Орієнтовна demo-оцінка, не медична рекомендація.</p></section>
          <section className="allergen-warning"><strong>Алергени: яйця та риба</strong><span>Перед реальною покупкою склад консервованого тунця та інших продуктів потрібно перевірити повторно.</span></section>
          <ButtonLink variant="secondary" fullWidth to={routes.results}>Спробувати іншу страву</ButtonLink>
        </aside>
      </div>
      <MobileDishActions total={omeletteTotal} servings={demoServings} to={`${routes.cart}?dish=omelette`} />
    </main>
  );
}
