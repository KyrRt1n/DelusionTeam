// Header / drawer catalog status: tells the user which catalog plans use and leads to the Silpo connection.

import type { SilpoConnection } from "./silpoClient.js";

export type CatalogBadge = { label: string; title: string; connected: boolean };

export function catalogBadge(status: SilpoConnection | undefined): CatalogBadge {
  if (status?.connected) {
    return { label: "Сільпо підключено", title: "Плани будуються за реальними цінами й наявністю Сільпо", connected: true };
  }
  if (status?.configured) {
    return { label: "Підключити Сільпо", title: "Зараз використовується демо-каталог. Підключіть акаунт Сільпо для реальних цін", connected: false };
  }
  return { label: "Демо-каталог", title: "Ціни та наявність — демонстраційні дані", connected: false };
}

/** Settings anchor of the "Підключення Сільпо" card. */
export const SILPO_CARD_ID = "silpo";
