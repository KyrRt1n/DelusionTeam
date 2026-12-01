import { AppIcon } from "../ui/AppIcon.js";
import { formatMoney } from "../../features/mealPlan/demoData.js";
import { ButtonLink } from "../ui/Button.js";
import GlassSurface from "../ui/GlassSurface.js";

type MobileDishActionsProps = { total: number; servings: number; to: string };

export default function MobileDishActions({ total, servings, to }: MobileDishActionsProps) {
  return (
    <aside className="dish-mobile-actions" aria-label="Дії зі стравою">
      <GlassSurface className="dish-actions-glass" blur={8}>
        <div className="dish-actions-total"><small>Демо · {servings} порції</small><strong data-motion-counter>{formatMoney(total)}</strong></div>
        <ButtonLink to={to}>До списку <AppIcon name="cart" size={18} /></ButtonLink>
      </GlassSurface>
    </aside>
  );
}
