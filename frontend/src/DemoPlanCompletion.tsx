import { useState } from "react";

import heroImage from "../../design/stitch/cooksi-v1/appetizing_overhead_or_45_degree_angle_food_photography_of_cooked_chicken/screen.png";
import "./completion.css";

export type CompletionStep = 7 | 8 | 9 | 10;

type Alternative = {
  id: "turkey" | "thigh" | "organic";
  name: string;
  pack: string;
  price: number;
  protein: string;
  note: string;
};

const turkeyAlternative: Alternative = {
  id: "turkey",
  name: "Філе індички охолоджене",
  pack: "450 г · потрібно 400 г · залишок 50 г",
  price: 105,
  protein: "44 г білка*",
  note: "Рекомендована demo-заміна",
};

const alternatives: Alternative[] = [
  turkeyAlternative,
  {
    id: "thigh",
    name: "Стегно куряче без кістки",
    pack: "450 г · потрібно 400 г · залишок 50 г",
    price: 112,
    protein: "38 г білка*",
    note: "Доступність: demo",
  },
  {
    id: "organic",
    name: "Філе куряче органічне",
    pack: "500 г · потрібно 400 г · залишок 100 г",
    price: 135,
    protein: "Немає даних",
    note: "Доступність: demo",
  },
];

const recipeSteps = [
  ["Зваріть гречку", "Промийте крупу, залийте водою та варіть під кришкою приблизно 15 хвилин."],
  ["Підготуйте філе", "Наріжте філе, додайте спеції та обсмажте на плиті до готовності."],
  ["Приготуйте овочі", "Розігрійте овочеву суміш на пательні або у мікрохвильовці."],
  ["Подайте страву", "Викладіть гречку, філе й овочі та додайте свіжу зелень."],
] as const;

const formatMoney = (value: number) => `${value.toFixed(2).replace(".", ",")} грн`;

export default function DemoPlanCompletion({
  step,
  onNavigate,
}: {
  step: CompletionStep;
  onNavigate: (step: 1 | 6 | CompletionStep) => void;
}) {
  const [replacementApplied, setReplacementApplied] = useState(false);
  const [selectedAlternativeId, setSelectedAlternativeId] = useState<Alternative["id"]>("turkey");
  const [confirmed, setConfirmed] = useState(false);
  const [showPartial, setShowPartial] = useState(false);
  const [notice, setNotice] = useState("");

  const selectedAlternative = alternatives.find((item) => item.id === selectedAlternativeId) ?? turkeyAlternative;
  const proteinName = replacementApplied ? selectedAlternative.name : "Філе куряче охолоджене";
  const proteinPrice = replacementApplied ? selectedAlternative.price : 119.5;
  const total = proteinPrice + 42 + 54.9;
  const remaining = 250 - total;

  const products = [
    { icon: "▤", name: proteinName, meta: replacementApplied ? selectedAlternative.pack : "500 г · потрібно 400 г · залишок 100 г", price: proteinPrice },
    { icon: "⠿", name: "Крупа гречана", meta: "800 г · потрібно 160 г · залишок 640 г", price: 42 },
    { icon: "◯", name: "Суміш овочева заморожена", meta: "400 г · потрібно 300 г · залишок 100 г", price: 54.9 },
    { icon: "▥", name: "Олія оливкова", meta: "25 мл із домашніх запасів", price: 0 },
  ];

  if (step === 7) {
    return (
      <section className="completion-screen details-screen" aria-labelledby="dish-title">
        <button className="text-button completion-back" type="button" onClick={() => onNavigate(6)}>← До варіантів вечері</button>

        <div className="details-layout">
          <div className="details-main">
            <img className="dish-hero-image" src={heroImage} alt="Куряче філе з гречкою та овочами" />
            <div className="detail-badges"><span>Рекомендований demo-варіант</span><span>25 хв</span><span>Плита</span></div>
            <h1 id="dish-title">Куряче філе з гречкою та овочами</h1>
            <p className="completion-lead">Збалансований демонстраційний варіант на дві порції. Дані про товари та поживність ще має надати backend.</p>

            <div className="constraint-reminder">
              <strong>Обмеження враховано у макеті</strong>
              <span>Без арахісу та грибів. Перед реальною покупкою склад кожного товару потрібно перевірити повторно.</span>
            </div>

            <div className="portion-row">
              <span><small>Кількість</small><strong>2 порції</strong></span>
              <div><button type="button">Порція замала</button><button type="button">Порція завелика</button></div>
            </div>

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
                  <span className="product-icon" aria-hidden="true">{product.icon}</span>
                  <span><strong>{product.name}</strong><small>{product.meta}</small>{index === 0 && replacementApplied && <em>Заміна застосована</em>}</span>
                  <span className="product-price"><strong>{formatMoney(product.price)}</strong>{index === 0 && <button type="button" onClick={() => onNavigate(8)}>Замінити</button>}</span>
                </article>
              ))}
            </div>
            <div className="leftover-callout">Залишки упаковок показані окремо, щоб майбутній backend міг врахувати їх у наступних планах.</div>
            <dl className="price-summary">
              <div><dt>Товари</dt><dd>{formatMoney(total)}</dd></div>
              <div><dt>Бюджет</dt><dd>250,00 грн</dd></div>
              <div className="price-summary-total"><dt>Залишок</dt><dd>{formatMoney(remaining)}</dd></div>
            </dl>
            <button className="primary-button full-button" type="button" onClick={() => onNavigate(9)}>Переглянути demo-кошик →</button>
          </aside>
        </div>
      </section>
    );
  }

  if (step === 8) {
    return (
      <section className="replacement-screen" aria-labelledby="replacement-title">
        <div className="replacement-panel">
          <button className="replacement-close" type="button" aria-label="Закрити вибір заміни" onClick={() => onNavigate(7)}>×</button>
          <p className="eyebrow">Порівняння demo-товарів</p>
          <h1 id="replacement-title">Оберіть заміну</h1>
          <p className="completion-lead">Порівняйте альтернативи за ціною, розміром упаковки та доступними даними.</p>

          <article className="current-product">
            <span className="product-icon" aria-hidden="true">▤</span>
            <span><small>Поточний товар</small><strong>Філе куряче охолоджене</strong><p>500 г · потрібно 400 г · 119,50 грн</p></span>
            <em>Доступність не підтверджена у demo</em>
          </article>

          <h2 className="section-title">Доступні альтернативи</h2>
          <div className="alternatives-grid" role="radiogroup" aria-label="Альтернативні товари">
            {alternatives.map((alternative) => {
              const selected = selectedAlternativeId === alternative.id;
              return (
                <button className={`alternative-card${selected ? " is-selected" : ""}`} type="button" role="radio" aria-checked={selected} onClick={() => setSelectedAlternativeId(alternative.id)} key={alternative.id}>
                  <span className="alternative-status">{alternative.note}</span>
                  <span className="alternative-visual" aria-hidden="true">{alternative.id === "turkey" ? "🍗" : alternative.id === "thigh" ? "🥩" : "🌿"}</span>
                  <strong>{alternative.name}</strong>
                  <small>{alternative.pack}</small>
                  <span className="alternative-meta"><em>{alternative.protein}</em><b>{formatMoney(alternative.price)}</b></span>
                </button>
              );
            })}
          </div>

          <div className="replacement-actions">
            <button className="text-button" type="button" onClick={() => onNavigate(7)}>Залишити початковий товар</button>
            <button className="primary-button" type="button" onClick={() => { setReplacementApplied(true); onNavigate(7); }}>Застосувати заміну · {formatMoney(selectedAlternative.price)}</button>
          </div>
        </div>
      </section>
    );
  }

  if (step === 9) {
    return (
      <section className="completion-screen cart-screen" aria-labelledby="cart-title">
        <button className="text-button completion-back" type="button" onClick={() => onNavigate(7)}>← Повернутися до страви</button>
        <div className="completion-heading">
          <p className="eyebrow">Фінальна frontend-перевірка</p>
          <h1 id="cart-title">Перевірте кошик</h1>
          <p>Перегляньте демонстраційний список. Жодних змін у зовнішньому кошику цей прототип не виконує.</p>
        </div>

        <div className="cart-layout">
          <div className="cart-main">
            <div className="store-summary"><span className="product-icon" aria-hidden="true">⌖</span><span><strong>Сільпо · Самовивіз</strong><small>Вибраний demo-магазин · Голосіївський район</small></span><em>Демо-каталог</em></div>
            <div className="allergen-warning"><strong>Перевірте етикетки перед покупкою</strong><span>Backend має повторно перевірити склад. Непідтверджений товар не можна вважати безпечним за замовчуванням.</span></div>

            <h2 className="section-title">Товари до замовлення</h2>
            <div className="cart-products">
              {products.map((product, index) => (
                <article className="cart-product" key={product.name}>
                  <span className="product-icon" aria-hidden="true">{product.icon}</span>
                  <span><strong>{product.name}</strong><small>{product.meta}</small>{index === 0 && replacementApplied && <em>Заміна збережена</em>}</span>
                  <b>{formatMoney(product.price)}</b>
                </article>
              ))}
            </div>
          </div>

          <aside className="cart-confirmation">
            <h2>Розрахунок вартості</h2>
            <dl className="price-summary">
              <div><dt>Товари</dt><dd>{formatMoney(total)}</dd></div>
              <div><dt>Бюджет</dt><dd>250,00 грн</dd></div>
              <div className="price-summary-total"><dt>Залишок</dt><dd>{formatMoney(remaining)}</dd></div>
            </dl>
            <div className="external-action-note"><strong>Майбутня зовнішня дія</strong><span>У робочій версії після підтвердження backend передасть перевірені позиції до зовнішнього кошика.</span></div>
            <label className="confirmation-checkbox"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span>Я перевірив товари, кількість і обмеження</span></label>
            <button className="primary-button full-button" type="button" disabled={!confirmed} onClick={() => onNavigate(10)}>Показати demo-підтвердження</button>
            <p className="button-help">Кнопка лише відкриє наступний екран інтерфейсу.</p>
          </aside>
        </div>
      </section>
    );
  }

  return (
    <section className={`completion-screen success-screen${showPartial ? " is-partial" : ""}`} aria-labelledby="success-title">
      <div className="success-hero">
        <span className="success-icon" aria-hidden="true">{showPartial ? "!" : "✓"}</span>
        <p className="eyebrow">Демо-стан відповіді backend</p>
        <h1 id="success-title">{showPartial ? "Додано не всі товари" : "Товари додано до кошика"}</h1>
        <p>{showPartial ? "Один товар не вдалося додати. Інші позиції залишилися у демонстраційному кошику." : "Так виглядатиме підтвердження після успішної відповіді зовнішнього сервісу."}</p>
      </div>

      <div className="success-layout">
        <div className="success-summary">
          <div className="success-total"><span><small>Сума до сплати</small><strong>{formatMoney(showPartial ? total - 54.9 : total)}</strong></span><em>{showPartial ? "2 з 3 товарів" : "3 товари"}</em></div>
          <div className="store-summary"><span className="product-icon" aria-hidden="true">⌖</span><span><strong>Пункт отримання</strong><small>Сільпо · Голосіївський район · Самовивіз</small></span></div>
          {showPartial && <div className="partial-warning"><strong>Не додано: овочева суміш</strong><span>Demo-причина: товар став недоступним. Поверніться до кошика та оберіть заміну.</span><button type="button" onClick={() => onNavigate(9)}>Повернутися до кошика</button></div>}
          <h2 className="section-title">Склад demo-відповіді</h2>
          {products.slice(0, showPartial ? 2 : 3).map((product) => <div className="success-product" key={product.name}><span className="product-icon" aria-hidden="true">{product.icon}</span><span><strong>{product.name}</strong><small>{product.meta.split(" · ")[0]}</small></span><b>{formatMoney(product.price)}</b></div>)}
        </div>

        <aside className="success-actions">
          <div className="external-action-note"><strong>Це лише frontend-візуалізація</strong><span>Реальний статус, ідентифікатор кошика та повідомлення валідації мають прийти з backend.</span></div>
          <button className="primary-button full-button" type="button" onClick={() => setNotice("У demo немає посилання на зовнішній кошик.")}>Відкрити demo-кошик</button>
          <button className="secondary-button full-button" type="button" onClick={() => setNotice("Збереження плану підключимо до backend пізніше.")}>Зберегти план</button>
          <button className="text-button" type="button" onClick={() => onNavigate(1)}>Створити новий план</button>
          <button className="state-preview-button" type="button" onClick={() => { setShowPartial((current) => !current); setNotice(""); }}>{showPartial ? "Показати повний успіх" : "Показати частковий успіх"}</button>
          <p className="action-notice" aria-live="polite">{notice}</p>
        </aside>
      </div>
    </section>
  );
}
