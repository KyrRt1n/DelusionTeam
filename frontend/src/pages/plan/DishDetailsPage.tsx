import { AppIcon } from "../../components/ui/AppIcon.js";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import heroImage from "../../assets/images/chicken-buckwheat.webp";
import { routes } from "../../app/routes.js";
import DishPhoto from "../../components/mealPlan/DishPhoto.js";
import MobileDishActions from "../../components/mealPlan/MobileDishActions.js";
import { ButtonLink } from "../../components/ui/Button.js";
import DishLink from "../../components/ui/DishLink.js";
import BudgetSummary from "../../components/mealPlan/BudgetSummary.js";
import { formatMoney, recipeSteps } from "../../features/mealPlan/demoData.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";

export default function DishDetailsPage() {
  const navigate = useNavigate();
  const [portionNotice, setPortionNotice] = useState("");
  const { form, products, replacementApplied, total } = useMealPlan();
  const proteinName = products[0]?.name ?? "Філе куряче охолоджене";

  return (
    <main className="completion-flow-root dish-with-mobile-actions" id="top">
      <section className="completion-screen details-screen" aria-labelledby="dish-title">
        <DishLink variant="text" className="completion-back" to={routes.results}><AppIcon name="arrow-left" /> До варіантів вечері</DishLink>

        <div className="details-layout">
          <div className="details-main">
            <DishPhoto dish="chicken" className="dish-hero-image" src={heroImage} alt="Куряче філе з гречкою та овочами" badges={["25 хв", "Плита", "2 порції"]} />
            <div className="detail-badges"><span>Рекомендований demo-варіант</span></div>
            <h1 id="dish-title">Куряче філе з гречкою та овочами</h1>
            <p className="completion-lead">Збалансований демонстраційний варіант на дві порції. Дані про товари та поживність ще має надати backend.</p>

            <div className="constraint-reminder">
              <strong>Обмеження враховано у макеті</strong>
              <span>Без арахісу та грибів. Перед реальною покупкою склад кожного товару потрібно перевірити повторно.</span>
            </div>

            <div className="portion-row">
              <span><small>Кількість</small><strong>2 порції</strong></span>
              <div><button type="button" onClick={() => setPortionNotice("У робочій версії backend запропонує більшу порцію.")}>Порція замала</button><button type="button" onClick={() => setPortionNotice("У робочій версії backend запропонує меншу порцію.")}>Порція завелика</button></div>
            </div>
            <p className="action-notice" aria-live="polite">{portionNotice}</p>

            <div className="nutrition-grid" aria-label="Орієнтовна поживність">
              <span><small>Калорії*</small><strong>≈ 620 ккал</strong></span>
              <span><small>Білки*</small><strong>42 г</strong></span>
              <span><small>Жири*</small><strong>16 г</strong></span>
              <span><small>Вуглеводи*</small><strong>68 г</strong></span>
            </div>
            <p className="source-note">* Орієнтовна demo-оцінка. Джерело буде показане після отримання перевірених даних.</p>

            <section className="content-card">
              <h2>Інгредієнти для страви</h2>
              <ul className="ingredient-list">
                <li><span>Гречана крупа</span><strong>160 г</strong></li>
                <li><span>{proteinName}</span><strong>400 г</strong></li>
                <li><span>Овочева суміш</span><strong>300 г</strong></li>
                <li><span>Оливкова олія</span><strong>15 мл</strong></li>
                <li><span>Сіль та духмяні трави</span><strong>за смаком</strong></li>
              </ul>
            </section>

            <section className="content-card">
              <h2>Покрокове приготування</h2>
              <ol className="recipe-list">
                {recipeSteps.map(([title, description], index) => (
                  <li key={title}><span>{index + 1}</span><div><strong>{title}</strong><p>{description}</p></div></li>
                ))}
              </ol>
            </section>
          </div>

          <aside className="basket-summary">
            <div className="basket-heading"><span><strong>Товари для страви</strong><small>Демо-каталог · 4 позиції</small></span><em>{formatMoney(total)}</em></div>
            <div className="product-list">
              {products.map((product, index) => (
                <article className="product-row" key={product.name}>
                  <span className="product-icon" aria-hidden="true"><AppIcon name={product.icon} /></span>
                  <span><strong>{product.name}</strong><small>{product.meta}</small>{index === 0 && replacementApplied && <em>Заміна застосована</em>}</span>
                  <span className="product-price"><strong>{formatMoney(product.price)}</strong>{index === 0 && <button type="button" onClick={() => navigate(routes.replacement)}>Замінити</button>}</span>
                </article>
              ))}
            </div>
            <div className="leftover-callout">Залишки упаковок показані окремо, щоб майбутній backend міг врахувати їх у наступних планах.</div>
            <BudgetSummary budget={form.budget} total={total} />
            <ButtonLink className="dish-desktop-cart-action" fullWidth to={routes.cart}><AppIcon name="cart" /> Переглянути demo-кошик</ButtonLink>
          </aside>
        </div>
      </section>
      <MobileDishActions total={total} servings={2} to={routes.cart} />
    </main>
  );
}
