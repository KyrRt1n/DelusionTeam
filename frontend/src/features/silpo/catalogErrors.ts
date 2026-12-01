// One wording for store-catalog failures (424 PROVIDER_UNAVAILABLE, 429 RATE_LIMITED) on every screen.

import { MealPlanHttpError, type CatalogInfo } from "../mealPlan/mealPlanClient.js";
import type { SilpoConnection } from "./silpoClient.js";

export function needsSilpoReconnect(error: unknown, catalog: CatalogInfo | undefined, connection: SilpoConnection | undefined): boolean {
  return error instanceof MealPlanHttpError && error.status === 424
    && catalog?.provider === "silpo" && connection?.configured === true && !connection.connected;
}

/**
 * Text for a catalog failure, or null when the status is not a catalog one.
 * `keepsData`: the screen still shows the previous numbers (resize, replacement), so the text says so.
 */
export function catalogErrorMessage(status: number, keepsData = false): string | null {
  if (status === 424) {
    return keepsData
      ? "Каталог магазину тимчасово недоступний. Попередні дані збережено, спробуйте пізніше."
      : "Каталог магазину тимчасово недоступний. Спробуйте за хвилину.";
  }
  if (status === 429) return "Забагато запитів до каталогу. Зачекайте хвилину й спробуйте ще раз.";
  return null;
}
