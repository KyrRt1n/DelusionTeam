import { AppIcon } from "../components/ui/AppIcon.js";
import { useState } from "react";
import { routes } from "../app/routes.js";
import SystemState from "../components/system/SystemState.js";
import { Button, ButtonLink } from "../components/ui/Button.js";
import ConfirmationModal from "../components/ui/ConfirmationModal.js";

export default function SystemStatesPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notice, setNotice] = useState("");

  return (
    <main className="secondary-page states-page" id="top">
      <div className="secondary-heading-row">
        <div><p className="eyebrow">Frontend UI library</p><h1>Системні стани Cooksi</h1><p>Демонстраційні компоненти для завантаження, помилок, безпеки та відновлення.</p></div>
        <Button onClick={() => setDialogOpen(true)}>Тестовий діалог</Button>
      </div>

      <div className="states-layout">
        <section className="states-group"><h2>Пошук магазинів</h2>
          <SystemState icon="search" title="Шукаємо магазини…" description="Підготовлюємо демонстраційні варіанти за вибраним районом." />
          <SystemState icon="search" title="Не знайшли магазинів за цим запитом" description="Спробуйте вказати район або обрати магазин вручну." tone="warning"><ButtonLink variant="secondary" to={routes.store}>Змінити запит</ButtonLink></SystemState>
          <SystemState icon="offline" title="Каталог тимчасово недоступний" description="Можна продовжити з demo-даними, не втрачаючи налаштувань." tone="warning"><Button variant="secondary" onClick={() => setNotice("Увімкнено demo-каталог для frontend-прототипу.")}>Продовжити з demo-каталогом</Button></SystemState>
        </section>

        <section className="states-group"><h2>Бюджет і сесія</h2>
          <SystemState icon="wallet" title="Кошик перевищує бюджет на 34,20 грн" description="Покажіть дешевші варіанти або змініть бюджет." tone="danger"><ButtonLink to={routes.results}>Дешевші варіанти</ButtonLink><ButtonLink variant="secondary" to={routes.settings}>Змінити бюджет</ButtonLink></SystemState>
          <SystemState icon="clock" title="Сесію каталогу завершено" description="Підключення до реального каталогу ще не реалізовано. Можна продовжити з demo-даними." tone="warning"><Button variant="secondary" onClick={() => setNotice("Повторне підключення потребуватиме backend.")}>Підключитися знову</Button><Button onClick={() => setNotice("Продовжуємо з demo-даними.")}>Demo-дані</Button></SystemState>
          <SystemState icon="check" title="Налаштування збережено" description="Зміни діють у поточному frontend-сеансі." tone="success" />
        </section>

        <section className="states-group"><h2>Товари та безпека</h2>
          <SystemState icon="package" title="Товар став недоступним" description="Відкрийте збережений план і натисніть «Замінити» біля товару в списку покупок." tone="warning"><ButtonLink to={routes.plans}>Мої плани</ButtonLink></SystemState>
          <SystemState icon="info" title="Немає перевірених даних про поживність" description="Невідоме значення не прирівнюється до нуля." />
          <SystemState icon="blocked" title="Заблоковано перевіркою алергенів" description="Не вдалося надійно перевірити склад. Варіант не можна додати до кошика." tone="danger"><Button variant="secondary" disabled>Додати до кошика</Button></SystemState>
        </section>
      </div>

      <section className="secondary-card validation-showcase"><h2>Валідація форми</h2><div className="validation-grid"><label>Бюджет на один прийом їжі<input className="has-error" placeholder="Введіть суму…" /><small>Поле обов’язкове для заповнення</small></label><label>Кількість порцій<input className="has-error" value="-2" readOnly /><small>Значення має бути додатним числом</small></label><fieldset><legend>Оберіть техніку</legend><span className="validation-box">Не обрано жодного приладу</span></fieldset></div><Button disabled>Продовжити</Button></section>
      <p className="action-notice" aria-live="polite">{notice}</p>

      <ConfirmationModal open={dialogOpen} titleId="state-dialog-title" icon={<AppIcon name="warning" />} title="Тестовий системний діалог" description="Цей стан перевіряє затемнення, фокус і адаптивне розташування кнопок." confirmLabel="Підтвердити" onCancel={() => setDialogOpen(false)} onConfirm={() => { setDialogOpen(false); setNotice("Тестову дію підтверджено."); }} />
    </main>
  );
}
