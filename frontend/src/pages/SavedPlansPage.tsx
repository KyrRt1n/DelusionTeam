import { AppIcon } from "../components/ui/AppIcon.js";
import { useState } from "react";
import { useLocation } from "react-router-dom";

import chickenImage from "../assets/images/chicken-buckwheat.webp";
import omeletteImage from "../assets/images/tuna-omelette.webp";
import { routes } from "../app/routes.js";
import { Button, ButtonLink } from "../components/ui/Button.js";
import MotionChoices from "../components/ui/MotionChoices.js";
import AnimatedSelect from "../components/ui/AnimatedSelect.js";
import DishLink from "../components/ui/DishLink.js";
import { savedPlans } from "../features/savedPlans/demoSavedPlans.js";
import { useMealPlan } from "../features/mealPlan/MealPlanProvider.js";

type Filter = "all" | "quick" | "protein";

export function getSavedPlansEmptyState(availableCount: number, hasActiveFilters: boolean) {
  if (availableCount > 0 && hasActiveFilters) {
    return {
      title: "Нічого не знайдено",
      description: "Спробуйте змінити пошуковий запит або скинути фільтри.",
    };
  }

  return {
    title: "У вас ще немає збережених планів",
    description: "Створіть перший план харчування — він з’явиться на цій сторінці.",
  };
}

export default function SavedPlansPage() {
  const location = useLocation();
  const { startNewPlan } = useMealPlan();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<"newest" | "price">("newest");
  const deletedId = (location.state as { deletedId?: string } | null)?.deletedId;

  const normalizedQuery = query.trim().toLocaleLowerCase("uk");
  const availablePlans = savedPlans.filter((plan) => plan.id !== deletedId);
  const hasActiveFilters = Boolean(normalizedQuery) || filter !== "all";
  const visiblePlans = [...availablePlans]
    .filter((plan) => filter === "all" || plan.tags.includes(filter))
    .filter((plan) => !normalizedQuery || plan.title.toLocaleLowerCase("uk").includes(normalizedQuery))
    .sort((left, right) => sort === "price" ? left.price.localeCompare(right.price) : right.date.localeCompare(left.date));
  const emptyState = getSavedPlansEmptyState(availablePlans.length, hasActiveFilters);

  return (
    <main className="secondary-page plans-page" id="top">
      <div className="secondary-heading-row">
        <div>
          <p className="eyebrow">Історія та обране</p>
          <h1>Мої плани</h1>
          <p>Переглядайте збережені варіанти та повертайтеся до улюблених страв.</p>
        </div>
        <ButtonLink to={routes.store} onClick={startNewPlan}><AppIcon name="plus" /> Створити новий план</ButtonLink>
      </div>

      {deletedId && <div className="success-banner" role="status">Збережений план видалено у frontend-demo.</div>}

      <section className="plans-toolbar" aria-label="Пошук і фільтри планів">
        <label className="plans-search"><AppIcon name="search" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Знайти план або страву…" /></label>
        <MotionChoices className="plans-filters" value={filter}>
          <button className={filter === "all" ? "is-selected" : ""} type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>Усі плани</button>
          <button className={filter === "quick" ? "is-selected" : ""} type="button" aria-pressed={filter === "quick"} onClick={() => setFilter("quick")}>Швидкі</button>
          <button className={filter === "protein" ? "is-selected" : ""} type="button" aria-pressed={filter === "protein"} onClick={() => setFilter("protein")}>Високий білок</button>
        </MotionChoices>
        <AnimatedSelect label="Сортування планів" value={sort} onChange={(value) => setSort(value as "newest" | "price")} options={[{ value: "newest", label: "Спочатку нові" }, { value: "price", label: "За ціною" }]} />
      </section>

      {visiblePlans.length > 0 ? (
        <section className="saved-plan-grid" aria-label="Збережені плани">
          {visiblePlans.map((plan) => (
            <article className="saved-plan-card" key={plan.id}>
              <div className="saved-plan-image">
                <img data-dish-photo={plan.id === "chicken-buckwheat" ? "chicken" : "omelette"} src={plan.id === "chicken-buckwheat" ? chickenImage : omeletteImage} alt={plan.title} />
                <span>Demo-каталог</span><em>Збережено</em>
              </div>
              <div className="saved-plan-copy">
                <small>{plan.date}</small>
                <h2>{plan.title}</h2>
                <div className="plan-meta"><span><AppIcon name="servings" /> {plan.servings} порції</span><span><AppIcon name="clock" /> {plan.minutes} хв</span><span>Плита</span></div>
                <p>{plan.description}</p>
                <div className="saved-plan-footer"><span><small>Орієнтовна вартість</small><strong>{plan.price}</strong></span><DishLink to={plan.route}>Відкрити план <AppIcon name="arrow-right" size={17} /></DishLink></div>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <section className="plans-empty" aria-labelledby="empty-plans-title">
          <AppIcon name={hasActiveFilters ? "search" : "plans"} />
          <h2 id="empty-plans-title">{emptyState.title}</h2>
          <p>{emptyState.description}</p>
          {hasActiveFilters
            ? <Button onClick={() => { setQuery(""); setFilter("all"); }}>Скинути пошук і фільтри</Button>
            : <ButtonLink to={routes.store}>Підібрати страви</ButtonLink>}
        </section>
      )}
    </main>
  );
}
