import { AppIcon } from "../components/ui/AppIcon.js";
import heroImage from "../assets/images/chicken-buckwheat.webp";
import { routes } from "../app/routes.js";
import { ButtonLink } from "../components/ui/Button.js";

const features = [
  { icon: "wallet", title: "Під ваш бюджет і техніку", description: "Враховуємо суму, час і прилади, які є на вашій кухні." },
  { icon: "receipt", title: "Фактична вартість упаковок", description: "Показуємо, скільки коштує весь список продуктів, а не лише порції." },
  { icon: "shield", title: "Обмеження під контролем", description: "Прибираємо небажані інгредієнти та пояснюємо кожну заміну." },
] as const;

export default function HomePage() {
  return (
    <main id="top">
      <section className="hero" id="create" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow">Розумний помічник для домашнього меню</p>
          <h1 id="hero-title">Що приготувати сьогодні?</h1>
          <p className="hero-lead">Складіть реалістичний план харчування з урахуванням бюджету, кухонної техніки та ваших уподобань.</p>
          <div className="hero-actions">
            <ButtonLink to={routes.store}>Підібрати страви <AppIcon name="arrow-right" /></ButtonLink>
            <ButtonLink variant="secondary" to={routes.plans}><AppIcon name="plans" /> Переглянути останні плани</ButtonLink>
          </div>
        </div>

        <div className="hero-visual" aria-label="Приклад готової домашньої страви">
          <img src={heroImage} alt="Курка з овочами та зеленню на світлій тарілці" />
          <div className="budget-card"><span className="budget-icon" aria-hidden="true"><AppIcon name="check" /></span><span><strong>Бюджет враховано</strong><small>Без прихованої вартості упаковок</small></span></div>
        </div>
      </section>

      <section className="features" aria-label="Переваги Cooksi">
        {features.map((feature) => (
          <article className="feature-card" key={feature.title}>
            <span className="feature-icon" aria-hidden="true"><AppIcon name={feature.icon} /></span>
            <div><h2>{feature.title}</h2><p>{feature.description}</p></div>
          </article>
        ))}
      </section>
    </main>
  );
}
