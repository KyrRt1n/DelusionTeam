// Header / drawer catalog status: tells the user which catalog plans use and leads to the Silpo connection.

import { routes } from "../../app/routes.js";
import type { SilpoConnection } from "./silpoClient.js";

export type CatalogBadge = { label: string; title: string; connected: boolean; lost: boolean };

/** The account was linked in this browser and the server dropped the link (its token could not be refreshed). */
export function isSilpoLinkLost(status: SilpoConnection | undefined, wasConnected: boolean): boolean {
  return wasConnected && status?.configured === true && !status.connected;
}

/**
 * pending: the sign-in or connection status is still loading. A browser that had Silpo linked keeps showing it
 * (the link is usually still there) instead of flashing "Демо-каталог" for a moment.
 */
export function catalogBadge(status: SilpoConnection | undefined, wasConnected = false, pending = false): CatalogBadge {
  if (status === undefined && pending) {
    return wasConnected
      ? { label: "Сільпо підключено", title: "Перевіряємо підключення Сільпо", connected: true, lost: false }
      : { label: "Каталог…", title: "Перевіряємо, який каталог використовують плани", connected: false, lost: false };
  }
  if (status?.connected) {
    return { label: "Сільпо підключено", title: "Плани будуються за реальними цінами й наявністю Сільпо", connected: true, lost: false };
  }
  if (isSilpoLinkLost(status, wasConnected)) {
    return { label: "Перепідключити Сільпо", title: "Доступ до Сільпо завершився, плани знову рахуються за демо-каталогом", connected: false, lost: true };
  }
  if (status?.configured) {
    return { label: "Підключити Сільпо", title: "Зараз використовується демо-каталог. Підключіть акаунт Сільпо для реальних цін", connected: false, lost: false };
  }
  return { label: "Демо-каталог", title: "Ціни та наявність — демонстраційні дані", connected: false, lost: false };
}

/** Settings anchor of the "Підключення Сільпо" card. */
export const SILPO_CARD_ID = "silpo";
export const silpoSettingsPath = `${routes.settings}#${SILPO_CARD_ID}`;
