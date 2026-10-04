import { AppIcon } from "../../components/ui/AppIcon.js";
import { useMemo, useState } from "react";

import { FlowActions, Progress } from "../../components/flow/FlowNavigation.js";
import { Button } from "../../components/ui/Button.js";
import { InputField } from "../../components/ui/InputField.js";
import MotionChoices from "../../components/ui/MotionChoices.js";
import { routes } from "../../app/routes.js";
import { stores } from "../../features/mealPlan/demoData.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";
import type { StoreId } from "../../features/mealPlan/types.js";

export default function StoreSelectionPage() {
  const { form, updateForm } = useMealPlan();
  const [query, setQuery] = useState("");
  const visibleStores = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("uk");

    return (Object.entries(stores) as [StoreId, (typeof stores)[StoreId]][]).filter(([, store]) => (
      !normalizedQuery || `${store.name} ${store.meta}`.toLocaleLowerCase("uk").includes(normalizedQuery)
    ));
  }, [query]);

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
        <InputField label="Район або адреса" labelClassName="field-label" inputClassName="text-input" id="store-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Наприклад, Голосіївський район" help="Точна адреса не зберігається за замовчуванням." />

        <MotionChoices className="store-list" value={form.storeId} role="radiogroup" aria-label="Демонстраційні магазини">
          {visibleStores.map(([id, store]) => (
            <button className={`store-card${form.storeId === id ? " is-selected" : ""}`} type="button" role="radio" aria-checked={form.storeId === id} onClick={() => updateForm("storeId", id)} key={id}>
              <span className="store-pin" aria-hidden="true"><AppIcon name="pin" size={24} /></span>
              <span><strong>{store.name}</strong><small>{store.meta}</small><em>Демо-дані</em></span>
              <span className="radio-mark" aria-hidden="true" />
            </button>
          ))}
        </MotionChoices>
        {visibleStores.length === 0 && (
          <div className="info-callout" role="status">
            У demo-каталозі немає магазинів за цим запитом. <Button variant="text" onClick={() => setQuery("")}>Показати всі</Button>
          </div>
        )}

        <FlowActions backTo={routes.home} nextTo={routes.conditions} nextLabel="Далі: умови" />
      </section>
    </main>
  );
}
