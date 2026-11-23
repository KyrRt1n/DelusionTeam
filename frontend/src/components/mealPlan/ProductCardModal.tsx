import { formatMoney } from "../../features/mealPlan/demoData.js";
import { MealPlanHttpError, type ShoppingItem } from "../../features/mealPlan/mealPlanClient.js";
import { describePurchase, describeStock, formatAmount, formatDateTime, formatNutrient } from "../../features/mealPlan/planFormat.js";
import { useProductCard } from "../../features/mealPlan/useMealPlanApi.js";
import { catalogErrorMessage } from "../../features/silpo/catalogErrors.js";
import { AppIcon } from "../ui/AppIcon.js";
import ProductPhoto from "./ProductPhoto.js";
import { Button } from "../ui/Button.js";
import { useAnimatedPresence } from "../ui/useAnimatedPresence.js";
import { useFocusTrap } from "../ui/useFocusTrap.js";

type ProductCardModalProps = {
  planId: string;
  /** the shopping-list line the card was opened from; kept while the closing animation runs */
  item: ShoppingItem | null;
  open: boolean;
  onClose: () => void;
};

function cardErrorMessage(error: unknown): string {
  if (error instanceof MealPlanHttpError) {
    if (error.status === 401) return "Сесія завершилася. Увійдіть знову, щоб побачити дані магазину.";
    if (error.status === 404) return "Цього товару вже немає в плані.";
    const catalog = catalogErrorMessage(error.status);
    if (catalog) return catalog;
  }
  return "Не вдалося отримати дані магазину.";
}

/** Product card: live photo, price and stock of a plan product in the plan's store. */
export default function ProductCardModal({ planId, item, open, onClose }: ProductCardModalProps) {
  const presence = useAnimatedPresence<HTMLDivElement>(open, "dialog");
  const dialogRef = useFocusTrap<HTMLDivElement>(onClose, presence.present, presence.panelRef);
  const query = useProductCard(planId, open && item ? item.providerProductId : null);
  if (!presence.present || !item) return null;

  const card = query.data?.providerProductId === item.providerProductId ? query.data : undefined;
  const titleId = "product-card-title";

  return (
    <div ref={presence.backdropRef} className="modal-backdrop" data-closing={presence.closing || undefined} role="presentation" onClick={onClose}>
      <div
        ref={dialogRef}
        className="product-card-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={query.isFetching || undefined}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="product-card-close" aria-label="Закрити картку товару" onClick={onClose}><AppIcon name="close" /></button>

        <ProductPhoto className="product-card-photo" key={card?.imageUrl ?? item.imageUrl ?? "none"} src={card?.imageUrl ?? item.imageUrl ?? null} name={card?.name ?? item.name} iconSize={44} />

        <div className="product-card-body">
          <h2 id={titleId}>{card?.name ?? item.name}</h2>
          <p className="product-card-package">Упаковка {formatAmount(card?.packageSize ?? item.packageSize, card?.packageUnit ?? item.packageUnit)}</p>

          <div className="product-card-price">
            <strong>{formatMoney(card?.price ?? item.price)}</strong>
            {card?.oldPrice != null && <s aria-label={`Ціна без знижки ${formatMoney(card.oldPrice)}`}>{formatMoney(card.oldPrice)}</s>}
            <small>за упаковку</small>
          </div>

          {query.isPending && (
            <div className="product-card-skeleton">
              <span className="skeleton-status" role="status">Перевіряємо ціну й наявність у магазині…</span>
              <span className="skeleton-block skeleton-line" aria-hidden="true" />
              <span className="skeleton-block skeleton-line skeleton-line--short" aria-hidden="true" />
            </div>
          )}

          {query.isError && (
            <div className="product-card-status product-card-status--error" role="alert">
              <span>{cardErrorMessage(query.error)}</span>
              <Button variant="text" onClick={() => void query.refetch()}><AppIcon name="refresh" size={16} /> Ще раз</Button>
            </div>
          )}

          {card && (
            <>
              <p className={`product-card-stock${card.inStock ? "" : " product-card-stock--out"}`}>
                <AppIcon name={card.inStock ? "check" : "blocked"} size={16} /> {describeStock(card)}
              </p>
              <p className="product-card-branch"><AppIcon name="pin" size={16} /> {card.branch.displayName ?? "Магазин плану"}</p>
            </>
          )}

          <dl className="product-card-facts">
            <div><dt>У плані</dt><dd>{describePurchase(item)}</dd></div>
            <div><dt>Сума в плані</dt><dd>{formatMoney(item.lineTotal)}</dd></div>
            {card?.nutritionPer100g && (
              <div>
                <dt>На 100 г / мл</dt>
                <dd>
                  {formatNutrient(card.nutritionPer100g.kcal, "ккал")} · Б {formatNutrient(card.nutritionPer100g.proteinG, "г")} · Ж{" "}
                  {formatNutrient(card.nutritionPer100g.fatG, "г")} · В {formatNutrient(card.nutritionPer100g.carbsG, "г")}
                </dd>
              </div>
            )}
            {card?.composition && <div><dt>Склад</dt><dd>{card.composition}</dd></div>}
          </dl>

          {card && (
            <p className="product-card-note">
              {card.catalog.isDemoData
                ? "Демо-каталог: ціни умовні."
                : `Дані магазину на ${formatDateTime(card.checkedAt)}.`}
            </p>
          )}

          {card?.productUrl && (
            <a className="secondary-button product-card-link" href={card.productUrl} target="_blank" rel="noopener noreferrer">
              На сайті Сільпо <AppIcon name="arrow-right" size={16} />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
