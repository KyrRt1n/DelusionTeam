import { useState } from "react";
import { Link } from "react-router-dom";

import { routes } from "../app/routes.js";
import SystemState from "../components/system/SystemState.js";

export default function SystemStatesPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notice, setNotice] = useState("");

  return (
    <main className="secondary-page states-page" id="top">
      <div className="secondary-heading-row">
        <div><p className="eyebrow">Frontend UI library</p><h1>Системні стани Cooksi</h1><p>Демонстраційні компоненти для завантаження, помилок, безпеки та відновлення.</p></div>
        <button className="primary-button" type="button" onClick={() => setDialogOpen(true)}>Тестовий діалог</button>
      </div>

      <div className="states-layout">
        <section className="states-group"><h2>Пошук магазинів</h2>
          <SystemState icon="◌" title="Шукаємо магазини…" description="Підготовлюємо демонстраційні варіанти за вибраним районом." />
          <SystemState icon="⌕" title="Не знайшли магазинів за цим запитом" description="Спробуйте вказати район або обрати магазин вручну." tone="warning"><Link className="secondary-button" to={routes.store}>Змінити запит</Link></SystemState>
          <SystemState icon="⌁" title="Каталог тимчасово недоступний" description="Можна продовжити з demo-даними, не втрачаючи налаштувань." tone="warning"><button className="secondary-button" type="button" onClick={() => setNotice("Увімкнено demo-каталог для frontend-прототипу.")}>Продовжити з demo-каталогом</button></SystemState>
        </section>

        <section className="states-group"><h2>Бюджет і сесія</h2>
          <SystemState icon="₴" title="Кошик перевищує бюджет на 34,20 грн" description="Покажіть дешевші варіанти або змініть бюджет." tone="danger"><Link className="primary-button" to={routes.results}>Дешевші варіанти</Link><Link className="secondary-button" to={routes.settings}>Змінити бюджет</Link></SystemState>
          <SystemState icon="◷" title="Сесію каталогу завершено" description="Підключення до реального каталогу ще не реалізовано. Можна продовжити з demo-даними." tone="warning"><button className="secondary-button" type="button" onClick={() => setNotice("Повторне підключення потребуватиме backend.")}>Підключитися знову</button><button className="primary-button" type="button" onClick={() => setNotice("Продовжуємо з demo-даними.")}>Demo-дані</button></SystemState>
          <SystemState icon="✓" title="Налаштування збережено" description="Зміни діють у поточному frontend-сеансі." tone="success" />
        </section>

        <section className="states-group"><h2>Товари та безпека</h2>
          <SystemState icon="▤" title="Товар став недоступним" description="Оберіть демонстраційну заміну перед підтвердженням." tone="warning"><Link className="primary-button" to={routes.replacement}>Обрати заміну</Link></SystemState>
          <SystemState icon="?" title="Немає перевірених даних про поживність" description="Невідоме значення не прирівнюється до нуля." />
          <SystemState icon="⊘" title="Заблоковано перевіркою алергенів" description="Не вдалося надійно перевірити склад. Варіант не можна додати до кошика." tone="danger"><button className="secondary-button" type="button" disabled>Додати до кошика</button></SystemState>
        </section>
      </div>

      <section className="secondary-card validation-showcase"><h2>Валідація форми</h2><div className="validation-grid"><label>Бюджет на один прийом їжі<input className="has-error" placeholder="Введіть суму…" /><small>Поле обов’язкове для заповнення</small></label><label>Кількість порцій<input className="has-error" value="-2" readOnly /><small>Значення має бути додатним числом</small></label><fieldset><legend>Оберіть техніку</legend><span className="validation-box">Не обрано жодного приладу</span></fieldset></div><button className="primary-button" type="button" disabled>Продовжити</button></section>
      <p className="action-notice" aria-live="polite">{notice}</p>

      {dialogOpen && <div className="modal-backdrop" role="presentation" onClick={() => setDialogOpen(false)}><div className="confirmation-modal" role="dialog" aria-modal="true" aria-labelledby="state-dialog-title" onClick={(event) => event.stopPropagation()}><span className="modal-danger-icon" aria-hidden="true">!</span><div><h2 id="state-dialog-title">Тестовий системний діалог</h2><p>Цей стан перевіряє затемнення, фокус і адаптивне розташування кнопок.</p></div><div className="modal-actions"><button className="secondary-button" type="button" onClick={() => setDialogOpen(false)}>Скасувати</button><button className="primary-button" type="button" onClick={() => { setDialogOpen(false); setNotice("Тестову дію підтверджено."); }}>Підтвердити</button></div></div></div>}
    </main>
  );
}
