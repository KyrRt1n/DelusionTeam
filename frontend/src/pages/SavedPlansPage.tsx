import { useMemo, useState } from "react";
import { useLocation } from "react-router-dom";

import chickenImage from "../../../design/stitch/cooksi-v1/appetizing_overhead_or_45_degree_angle_food_photography_of_cooked_chicken/screen.png";
import omeletteImage from "../../../design/stitch/cooksi-v1/appetizing_warm_lunch_bowl_with_fluffy_omelette_canned_tuna_fresh_greens_cherry/screen.png";
import { routes } from "../app/routes.js";
import { ButtonLink } from "../components/ui/Button.js";
import { savedPlans } from "../features/savedPlans/demoSavedPlans.js";

type Filter = "all" | "quick" | "protein";

export default function SavedPlansPage() {
  const location = useLocation();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<"newest" | "price">("newest");
  const deletedId = (location.state as { deletedId?: string } | null)?.deletedId;

  const visiblePlans = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("uk");
    return [...savedPlans]
      .filter((plan) => plan.id !== deletedId)
      .filter((plan) => filter === "all" || plan.tags.includes(filter))
      .filter((plan) => !normalizedQuery || plan.title.toLocaleLowerCase("uk").includes(normalizedQuery))
      .sort((left, right) => sort === "price" ? left.price.localeCompare(right.price) : right.date.localeCompare(left.date));
  }, [deletedId, filter, query, sort]);

  return (
    <main className="secondary-page plans-page" id="top">
      <div className="secondary-heading-row">
        <div>
          <p className="eyebrow">Історія та обране</p>
          <h1>Мої плани</h1>
          <p>Переглядайте збережені варіанти та повертайтеся до улюблених страв.</p>
        </div>
        <ButtonLink to={routes.store}>＋ Створити новий план</ButtonLink>
      </div>

      {deletedId && <div className="success-banner" role="status">Збережений план видалено у frontend-demo.</div>}

      <section className="plans-toolbar" aria-label="Пошук і фільтри планів">
        <label className="plans-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Знайти план або страву…" /></label>
        <div className="plans-filters">
          <button className={filter === "all" ? "is-selected" : ""} type="button" onClick={() => setFilter("all")}>Усі плани</button>
          <button className={filter === "quick" ? "is-selected" : ""} type="button" onClick={() => setFilter("quick")}>Швидкі</button>
          <button className={filter === "protein" ? "is-selected" : ""} type="button" onClick={() => setFilter("protein")}>Високий білок</button>
        </div>
        <select aria-label="Сортування планів" value={sort} onChange={(event) => setSort(event.target.value as "newest" | "price")}>
          <option value="newest">Спочатку нові</option>
          <option value="price">За ціною</option>
        </select>
      </section>

      {visiblePlans.length > 0 ? (
        <section className="saved-plan-grid" aria-label="Збережені плани">
          {visiblePlans.map((plan) => (
            <article className="saved-plan-card" key={plan.id}>
              <div className="saved-plan-image">
                <img src={plan.id === "chicken-buckwheat" ? chickenImage : omeletteImage} alt={plan.title} />
                <span>Demo-каталог</span><em>Збережено</em>
              </div>
              <div className="saved-plan-copy">
                <small>{plan.date}</small>
                <h2>{plan.title}</h2>
                <div className="plan-meta"><span>♧ {plan.servings} порції</span><span>◷ {plan.minutes} хв</span><span>Плита</span></div>
                <p>{plan.description}</p>
                <div className="saved-plan-footer"><span><small>Орієнтовна вартість</small><strong>{plan.price}</strong></span><ButtonLink to={plan.route}>Відкрити план →</ButtonLink></div>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <section className="plans-empty" aria-labelledby="empty-plans-title">
          <span aria-hidden="true">🍽</span>
          <h2 id="empty-plans-title">У вас ще немає збережених планів</h2>
          <p>Створіть перший план харчування — він з’явиться на цій сторінці.</p>
          <ButtonLink to={routes.store}>Підібрати страви</ButtonLink>
        </section>
      )}
    </main>
  );
}
