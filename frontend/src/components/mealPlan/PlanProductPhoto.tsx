import type { CatalogInfo } from "../../features/mealPlan/mealPlanClient.js";
import { useProductCard } from "../../features/mealPlan/useMealPlanApi.js";
import ProductPhoto from "./ProductPhoto.js";

type PlanProductPhotoProps = {
  planId: string;
  catalog: CatalogInfo;
  item: { providerProductId: string; name: string; imageUrl?: string | null | undefined };
  className: string;
  iconSize?: number;
};

/** Store photos are saved with the plan; Silpo plans saved before that are still missing one. */
export function needsPhotoLookup(catalog: CatalogInfo, imageUrl: string | null | undefined): boolean {
  return !imageUrl && catalog.provider === "silpo";
}

/**
 * Photo of a plan product. When the stored plan has none, a Silpo plan reads it from the product card
 * (the same cached request the card modal uses); the mock catalog has no photos to look up.
 */
export default function PlanProductPhoto({ planId, catalog, item, className, iconSize = 24 }: PlanProductPhotoProps) {
  const lookup = needsPhotoLookup(catalog, item.imageUrl);
  const card = useProductCard(planId, lookup ? item.providerProductId : null);
  const src = item.imageUrl ?? (card.data?.providerProductId === item.providerProductId ? card.data.imageUrl : null);
  return <ProductPhoto className={className} key={src ?? "none"} src={src} name={item.name} iconSize={iconSize} />;
}
