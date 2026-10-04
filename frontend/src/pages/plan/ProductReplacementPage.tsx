import { AppIcon } from "../../components/ui/AppIcon.js";
import { useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { Button } from "../../components/ui/Button.js";
import { useSuccessToast } from "../../components/ui/SuccessToastProvider.js";
import MotionChoices from "../../components/ui/MotionChoices.js";
import { alternatives, formatMoney } from "../../features/mealPlan/demoData.js";
import { useMealPlan } from "../../features/mealPlan/MealPlanProvider.js";

export default function ProductReplacementPage() {
  const navigate = useNavigate();
  const notifySuccess = useSuccessToast();
  const { applyReplacement, products, selectedAlternative, selectedAlternativeId, setSelectedAlternativeId } = useMealPlan();
  const currentProduct = products[0];

  return (
    <main className="completion-flow-root" id="top">
      <section className="replacement-screen" aria-labelledby="replacement-title">
        <div className="replacement-panel">
          <button className="replacement-close" type="button" aria-label="Закрити вибір заміни" onClick={() => navigate(routes.dish)}><AppIcon name="close" /></button>
          <p className="eyebrow">Порівняння demo-товарів</p>
          <h1 id="replacement-title">Оберіть заміну</h1>
          <p className="completion-lead">Порівняйте альтернативи за ціною, розміром упаковки та доступними даними.</p>

          <article className="current-product">
            <span className="product-icon" aria-hidden="true"><AppIcon name={currentProduct?.icon ?? "poultry"} /></span>
            <span><small>Поточний товар</small><strong>{currentProduct?.name}</strong><p>{currentProduct?.meta} · {formatMoney(currentProduct?.price ?? 0)}</p></span>
            <em>Доступність не підтверджена у demo</em>
          </article>

          <h2 className="section-title">Доступні альтернативи</h2>
          <MotionChoices className="alternatives-grid" value={selectedAlternativeId} role="radiogroup" aria-label="Альтернативні товари">
            {alternatives.map((alternative) => {
              const selected = selectedAlternativeId === alternative.id;
              return (
                <button className={`alternative-card${selected ? " is-selected" : ""}`} type="button" role="radio" aria-checked={selected} onClick={() => setSelectedAlternativeId(alternative.id)} key={alternative.id}>
                  <span className="alternative-status">{alternative.note}</span>
                  <span className="alternative-visual" aria-hidden="true"><AppIcon name="poultry" /></span>
                  <strong>{alternative.name}</strong>
                  <small>{alternative.pack}</small>
                  <span className="alternative-meta"><em>{alternative.protein}</em><b>{formatMoney(alternative.price)}</b></span>
                </button>
              );
            })}
          </MotionChoices>

          <div className="replacement-actions">
            <Button variant="text" onClick={() => navigate(routes.dish)}>Повернутися без змін</Button>
            <Button onClick={() => { applyReplacement(); notifySuccess(`Demo-заміна застосована: ${selectedAlternative.name}.`); navigate(routes.dish); }}><AppIcon name="refresh" /> Застосувати заміну · {formatMoney(selectedAlternative.price)}</Button>
          </div>
        </div>
      </section>
    </main>
  );
}
