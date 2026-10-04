import { AppIcon } from "../ui/AppIcon.js";
import { type ButtonVariant } from "../ui/Button.js";
import DishLink from "../ui/DishLink.js";

type DishCardProps = {
  badge: string;
  badgeTone?: "recommended" | "neutral";
  photoClassName: string;
  dish?: "chicken" | "omelette";
  title: string;
  meta: string;
  calories: string;
  protein: string;
  price: string;
  remaining: string;
  overBudget?: boolean;
  to: string;
  actionVariant?: ButtonVariant;
};

export default function DishCard({
  badge,
  badgeTone = "recommended",
  photoClassName,
  dish,
  title,
  meta,
  calories,
  protein,
  price,
  remaining,
  overBudget = false,
  to,
  actionVariant = "primary",
}: DishCardProps) {
  return (
    <article className={`meal-card${badgeTone === "recommended" ? " is-recommended" : ""}`}>
      <span className={`meal-badge${badgeTone === "neutral" ? " meal-badge-neutral" : ""}`}>{badge}</span>
      <div data-dish-photo={dish} className={`meal-photo ${photoClassName}`} role="img" aria-label={title} />
      <div className="meal-content">
        <h2>{title}</h2>
        <p>{meta}</p>
        <div className="meal-metrics">
          <span><strong>{calories}</strong><small>ккал / порція*</small></span>
          <span><strong>{protein}</strong><small>білка*</small></span>
        </div>
        <div className="meal-price">
          <span><strong>{price}</strong><small>за демонстраційні покупки</small></span>
          <em>{overBudget ? remaining : `${remaining} залишиться`}</em>
        </div>
        <DishLink variant={actionVariant} to={to}>Переглянути страву <AppIcon name="arrow-right" size={17} /></DishLink>
      </div>
    </article>
  );
}
