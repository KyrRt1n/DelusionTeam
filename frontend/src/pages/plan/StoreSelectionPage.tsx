import { FlowActions, Progress } from "../../components/flow/FlowNavigation.js";
import { routes } from "../../app/routes.js";
import { stores } from "../../features/mealPlan/demoData.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import type { StoreId } from "../../features/mealPlan/types.js";

export default function StoreSelectionPage() {
  const { form, updateForm } = useMealPlan();

  return (
    <main className="flow-page" id="top">
      <Progress step={1} />
      <section className="flow-panel" aria-labelledby="store-title">
        <div className="flow-heading">
          <p className="eyebrow">Крок 1 із 4</p>
          <h1 id="store-title">Де будемо купувати продукти?</h1>
          <p>Оберіть магазин для контексту каталогу. Зараз використовуються демонстраційні дані.</p>
        </div>

        <div className="demo-callout"><strong>Демо-каталог</strong><span>Ціни та наявність нижче не є актуальними даними магазину.</span></div>
        <label className="field-label" htmlFor="store-search">Район або адреса</label>
        <input className="text-input" id="store-search" placeholder="Наприклад, Голосіївський район" />
        <p className="field-help">Точна адреса не зберігається за замовчуванням.</p>

        <div className="store-list" role="radiogroup" aria-label="Демонстраційні магазини">
          {(Object.entries(stores) as [StoreId, (typeof stores)[StoreId]][]).map(([id, store]) => (
            <button className={`store-card${form.storeId === id ? " is-selected" : ""}`} type="button" role="radio" aria-checked={form.storeId === id} onClick={() => updateForm("storeId", id)} key={id}>
              <span className="store-pin" aria-hidden="true">⌖</span>
              <span><strong>{store.name}</strong><small>{store.meta}</small><em>Демо-дані</em></span>
              <span className="radio-mark" aria-hidden="true" />
            </button>
          ))}
        </div>

        <FlowActions backTo={routes.home} nextTo={routes.conditions} nextLabel="Далі: умови" />
      </section>
    </main>
  );
}
