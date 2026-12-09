import { formatMoney } from "../../features/mealPlan/demoData.js";
import { MealPlanHttpError, type CatalogInfo, type ShoppingItem } from "../../features/mealPlan/mealPlanClient.js";
import { describePurchase, describeStock, formatAmount, formatDateTime, formatNutrient } from "../../features/mealPlan/planFormat.js";
import { useProductCard } from "../../features/mealPlan/useMealPlanApi.js";
import { catalogErrorMessage } from "../../features/silpo/catalogErrors.js";
import { silpoSettingsPath } from "../../features/silpo/catalogStatus.js";
import { useNeedsSilpoReconnect } from "../../features/silpo/useSilpoConnection.js";
import { AppIcon } from "../ui/AppIcon.js";
import ProductPhoto from "./ProductPhoto.js";
import { Button, ButtonLink } from "../ui/Button.js";
import { useAnimatedPresence } from "../ui/useAnimatedPresence.js";
import { useFocusTrap } from "../ui/useFocusTrap.js";

type ProductCardModalProps = {
  planId: string;
  catalog: CatalogInfo;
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
export default function ProductCardModal({ planId, catalog, item, open, onClose }: ProductCardModalProps) {
  const presence = useAnimatedPresence<HTMLDivElement>(open, "dialog");
  const dialogRef = useFocusTrap<HTMLDivElement>(onClose, presence.present, presence.panelRef);
  const query = useProductCard(planId, open && item ? item.providerProductId : null);
  const reconnect = useNeedsSilpoReconnect(query.error, catalog);
  if (!presence.present || !item) return null;

  const checking = query.isPending || query.isFetching;
  const card = !checking && !query.isError && query.data?.providerProductId === item.providerProductId ? query.data : undefined;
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
        {/* The close button sits on the non-scrolling panel, so it stays reachable over long content. */}
        <button type="button" className="product-card-close" aria-label="Закрити картку товару" onClick={onClose}><AppIcon name="close" /></button>

        <div className="product-card-scroll">
          <ProductPhoto className="product-card-photo" key={card?.imageUrl ?? item.imageUrl ?? "none"} src={card?.imageUrl ?? item.imageUrl ?? null} name={card?.name ?? item.name} iconSize={44} />

          <div className="product-card-body">
            <h2 id={titleId}>{card?.name ?? item.name}</h2>
            {card?.inStock && (
              <div className="product-card-price">
                <small>{catalog.isDemoData ? "Демо-ціна" : "Поточна ціна"}</small>
                <strong>{formatMoney(card.price)}</strong>
                {card.oldPrice !== null && <s aria-label={`Ціна без знижки ${formatMoney(card.oldPrice)}`}>{formatMoney(card.oldPrice)}</s>}
                <small>за {formatAmount(card.packageSize, card.packageUnit)}</small>
              </div>
            )}

            {checking && (
              <div className="product-card-skeleton">
                <span className="skeleton-status" role="status">Перевіряємо ціну й наявність у магазині…</span>
                <span className="skeleton-block product-card-skeleton-price" aria-hidden="true" />
                <span className="skeleton-block skeleton-line" aria-hidden="true" />
                <span className="skeleton-block skeleton-line skeleton-line--short" aria-hidden="true" />
              </div>
            )}

            {query.isError && !checking && (
              <div className="product-card-status product-card-status--error" role="alert">
                <span>{reconnect ? "Підключіть «Сільпо» знову, щоб перевірити ціну й наявність." : cardErrorMessage(query.error)}</span>
                {reconnect
                  ? <ButtonLink variant="text" className="is-block" to={silpoSettingsPath} onClick={onClose}>Перепідключити Сільпо</ButtonLink>
                  : <Button variant="text" className="is-block" onClick={() => void query.refetch()}><AppIcon name="refresh" size={16} /> Ще раз</Button>}
              </div>
            )}

            {card && (
              <>
                <p className={`product-card-stock${card.inStock ? "" : " product-card-stock--out"}`}>
                  <AppIcon name={card.inStock ? "check" : "blocked"} size={16} /> {describeStock(card)}
                </p>
                {!card.inStock && !catalog.isDemoData && <p className="product-card-note">Поточна ціна недоступна.</p>}
                <p className="product-card-branch"><AppIcon name="pin" size={16} /> {card.branch.displayName ?? "Магазин плану"}</p>
              </>
            )}

            <dl className="product-card-facts">
              <div><dt>У плані</dt><dd>{describePurchase(item)}</dd></div>
              <div><dt>Ціна в плані</dt><dd>{formatMoney(item.price)} за {formatAmount(item.packageSize, item.packageUnit)}</dd></div>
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
            {(card?.nutritionPer100g || card?.composition) && <p className="product-card-note">Дані виробника; перевіряйте етикетку. Не є медичною порадою.</p>}

            {catalog.isDemoData
              ? <p className="product-card-note">Демо-каталог: ціни умовні.</p>
              : card && <p className="product-card-note">{card.inStock ? "Ціну й наявність перевірено" : "Наявність перевірено"} <time dateTime={card.checkedAt}>{formatDateTime(card.checkedAt)}</time>.</p>}

            {card?.productUrl && (
              <a className="secondary-button product-card-link" href={card.productUrl} target="_blank" rel="noopener noreferrer">
                На сайті Сільпо <AppIcon name="arrow-right" size={16} />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
