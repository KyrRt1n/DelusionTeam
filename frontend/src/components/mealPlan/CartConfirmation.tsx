import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { formatMoney } from "../../features/mealPlan/demoData.js";
import { confirmCart, MealPlanHttpError, type MealPlanResult } from "../../features/mealPlan/mealPlanClient.js";
import { formatGoodsCount } from "../../features/mealPlan/planFormat.js";
import { catalogErrorMessage } from "../../features/silpo/catalogErrors.js";
import { AppIcon } from "../ui/AppIcon.js";
import { Button } from "../ui/Button.js";

function cartErrorMessage(error: unknown): string {
  if (error instanceof MealPlanHttpError) {
    if (error.details?.["reason"] === "cart_write_unsupported") return "Запис у кошик цього магазину ще не підключено. Нічого не додано.";
    const catalog = catalogErrorMessage(error.status);
    if (catalog) return catalog;
  }
  return "Не вдалося додати товари в кошик. Нічого не змінено, спробуйте ще раз.";
}

/**
 * Safe-Write review: nothing is written to a cart until the user ticks the check and presses the button.
 * Silpo cart writes are not connected yet, so a Silpo plan explains that instead of offering the button.
 */
export default function CartConfirmation({ plan }: { plan: MealPlanResult }) {
  const [checked, setChecked] = useState(false);
  const mutation = useMutation({ mutationFn: () => confirmCart(plan.mealPlanId, true) });
  const count = plan.shoppingList.items.length;

  if (plan.catalog.provider === "silpo") {
    return (
      <section className="cart-write" aria-labelledby="cart-write-title">
        <h3 id="cart-write-title">Кошик «Сільпо»</h3>
        <p>Автоматичне додавання в кошик «Сільпо» ще не підключено: Cooksi не пише у ваш акаунт без перевіреного інструмента магазину. Купуйте за цим списком.</p>
      </section>
    );
  }

  if (mutation.data) {
    const cart = mutation.data;
    return (
      <section className="cart-write is-done" aria-labelledby="cart-write-title" role="status">
        <h3 id="cart-write-title"><AppIcon name="check" size={18} /> Додано в демо-кошик</h3>
        <p>Товарів: {cart.items.length} · {formatMoney(cart.totalPrice)} за цінами на момент підтвердження.</p>
        {cart.warnings.length > 0 && <ul className="cart-write-warnings">{cart.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
        <small>Це демонстраційний кошик тестового каталогу: справжнє замовлення не створено.</small>
      </section>
    );
  }

  return (
    <section className="cart-write" aria-labelledby="cart-write-title">
      <h3 id="cart-write-title">Демо-кошик</h3>
      <p>Cooksi додасть {formatGoodsCount(count)} цілими упаковками й перечитає ціни. Без вашого підтвердження нічого не додається.</p>
      <label className="cart-write-check">
        <input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)} />
        Товари, кількість і обмеження перевірено
      </label>
      <Button fullWidth disabled={!checked || mutation.isPending || count === 0} onClick={() => mutation.mutate()}>
        <AppIcon name="cart" /> {mutation.isPending ? "Додаємо…" : "Додати в демо-кошик"}
      </Button>
      {mutation.isError && <p className="field-error" role="alert">{cartErrorMessage(mutation.error)}</p>}
    </section>
  );
}
