import { AppIcon } from "../../components/ui/AppIcon.js";
import { routes } from "../../app/routes.js";
import { FlowActions } from "../../components/flow/FlowNavigation.js";

export default function PlanningPage() {
  return (
    <main className="flow-page" id="top">
      <section className="flow-panel planning-panel" aria-labelledby="planning-title">
        <div className="planning-orbit" aria-hidden="true"><AppIcon name="cooking" /></div>
        <div className="flow-heading">
          <p className="eyebrow">Демонстраційний розрахунок</p>
          <h1 id="planning-title">Готуємо ваш план</h1>
          <p>У реальному продукті тут працюватимуть каталог і модуль підбору. Зараз показуємо готовий demo-результат.</p>
        </div>
        <ol className="planning-list">
          <li className="is-complete"><span><AppIcon name="check" size={16} /></span>Підбираємо страви</li>
          <li className="is-complete"><span><AppIcon name="check" size={16} /></span>Перевіряємо техніку й обмеження</li>
          <li className="is-complete"><span><AppIcon name="check" size={16} /></span>Зіставляємо з demo-каталогом</li>
          <li className="is-active"><span>4</span>Рахуємо упаковки та бюджет</li>
        </ol>
        <FlowActions backTo={routes.review} nextTo={routes.results} nextLabel="Показати результат" />
      </section>
    </main>
  );
}
