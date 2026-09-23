import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import heroImage from "../../../design/stitch/cooksi-v1/appetizing_overhead_or_45_degree_angle_food_photography_of_cooked_chicken/screen.png";
import { routes } from "../app/routes.js";
import { recipeSteps } from "../features/mealPlan/demoData.js";

const savedProducts = [
  ["Філе індички охолоджене", "450 г · використано 400 г · залишок 50 г", "105,00 грн"],
  ["Крупа гречана", "800 г · використано 160 г · залишок 640 г", "42,00 грн"],
  ["Суміш овочева заморожена", "400 г · використано 300 г · залишок 100 г", "54,90 грн"],
  ["Оливкова олія", "15 мл із домашніх запасів", "0,00 грн"],
] as const;

export default function SavedPlanDetailsPage() {
  const navigate = useNavigate();
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <main className="secondary-page saved-detail-page" id="top">
      <div className="saved-detail-topline"><Link to={routes.plans}>← До моїх планів</Link><span>Збережено · 22 вересня 2026</span></div>
      <div className="saved-detail-title"><div><p className="eyebrow">Збалансований обід</p><h1>Куряче філе з гречкою та овочами</h1></div><div><button className="danger-button" type="button" onClick={() => setDeleteOpen(true)}>Видалити зі збережених</button><Link className="secondary-button" to={routes.store}>Створити схожий план</Link><Link className="primary-button" to={routes.dish}>Приготувати знову</Link></div></div>

      <div className="saved-detail-layout">
        <div className="saved-detail-main">
          <img className="saved-detail-hero" src={heroImage} alt="Куряче філе з гречкою та овочами" />
          <div className="saved-stats"><span><small>Порції</small><strong>2 порції</strong></span><span><small>Час</small><strong>25 хв</strong></span><span><small>Техніка</small><strong>Плита</strong></span><span><small>Вартість</small><strong>201,90 грн</strong></span></div>

          <section className="secondary-card">
            <div className="card-heading"><h2>Харчова цінність на порцію</h2><span>Орієнтовні demo-дані</span></div>
            <div className="saved-nutrition"><span><strong>620</strong><small>ккал</small></span><span><strong>42 г</strong><small>білки</small></span><span><strong>16 г</strong><small>жири</small></span><span><strong>68 г</strong><small>вуглеводи</small></span></div>
          </section>

          <section className="secondary-card"><h2>Інгредієнти рецепта на 2 порції</h2><ul className="saved-ingredients"><li><span>Гречана крупа</span><strong>160 г</strong></li><li><span>Філе індички</span><strong>400 г</strong></li><li><span>Овочева суміш</span><strong>300 г</strong></li><li><span>Оливкова олія</span><strong>15 мл</strong></li></ul></section>

          <section className="secondary-card"><h2>Покрокове приготування</h2><ol className="saved-recipe">{recipeSteps.map(([title, description], index) => <li key={title}><span>{index + 1}</span><div><strong>{title}</strong><p>{description}</p></div></li>)}</ol></section>
        </div>

        <aside className="saved-detail-aside">
          <section className="secondary-card cost-card"><div className="card-heading"><h2>Підсумок витрат</h2><span>У межах бюджету</span></div><dl><div><dt>Бюджет плану</dt><dd>250,00 грн</dd></div><div><dt>Фактична вартість</dt><dd>201,90 грн</dd></div><div><dt>Залишок</dt><dd>48,10 грн</dd></div></dl><small>Збережений demo-знімок. Актуальні ціни має надати backend.</small></section>
          <section className="secondary-card"><h2>Товари зі збереженого плану</h2><div className="saved-products">{savedProducts.map(([name, meta, price]) => <article key={name}><span><strong>{name}</strong><small>{meta}</small></span><b>{price}</b></article>)}</div></section>
          <section className="safe-note"><strong>Безпечно для demo-профілю</strong><span>Без арахісу та грибів. Перед покупкою склад товарів потрібно перевірити повторно.</span></section>
        </aside>
      </div>

      {deleteOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setDeleteOpen(false)}>
          <div className="confirmation-modal" role="dialog" aria-modal="true" aria-labelledby="delete-title" onClick={(event) => event.stopPropagation()}>
            <span className="modal-danger-icon" aria-hidden="true">⌫</span>
            <div><h2 id="delete-title">Видалити збережений план?</h2><p>Frontend-demo прибере цей план зі списку до наступного оновлення сторінки.</p></div>
            <div className="modal-actions"><button className="secondary-button" type="button" onClick={() => setDeleteOpen(false)}>Скасувати</button><button className="danger-button solid" type="button" onClick={() => navigate(routes.plans, { state: { deletedId: "chicken-buckwheat" } })}>Видалити план</button></div>
          </div>
        </div>
      )}
    </main>
  );
}
