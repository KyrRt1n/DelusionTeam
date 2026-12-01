// Remembers in this browser that the Silpo account was linked. The backend refreshes access tokens itself and
// drops the link only when the refresh fails, so "was linked, now is not" (without the user disconnecting)
// means the link was lost and the user should connect again.

type FlagStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const KEY = "cooksi.silpo.wasConnected";

function storage(): FlagStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function wasSilpoConnected(store: FlagStorage | null = storage()): boolean {
  try {
    return store?.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function rememberSilpoConnected(connected: boolean, store: FlagStorage | null = storage()): void {
  try {
    if (connected) store?.setItem(KEY, "1");
    else store?.removeItem(KEY);
  } catch {
    // Private mode or blocked storage: the lost-link hint is a convenience, the app works without it.
  }
}
