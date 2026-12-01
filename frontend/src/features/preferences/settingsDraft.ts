// Unsaved Settings edits: whether the draft differs from the saved profile, and keeping the draft for this
// browser tab so leaving the page (or reloading it) does not silently throw the edits away.

import { isProfileUpdate, type ProfileUpdate } from "./preferencesClient.js";

type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const KEY = "cooksi.settings.draft";

function storage(): DraftStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** Order of toggled options does not matter: turning an appliance off and on again is not a change. */
function canonical(profile: ProfileUpdate): string {
  return JSON.stringify({
    ...profile,
    appliances: [...profile.appliances].sort(),
    allergens: [...profile.allergens].sort(),
  });
}

export function hasUnsavedChanges(draft: ProfileUpdate, saved: ProfileUpdate): boolean {
  return canonical(draft) !== canonical(saved);
}

/**
 * Remembers the draft together with the version (updatedAt) of the profile it was edited from.
 * A draft of an older version is dropped on restore: the profile changed since, e.g. a plan saved new conditions.
 */
export function rememberSettingsDraft(version: string, draft: ProfileUpdate, store: DraftStorage | null = storage()): void {
  try {
    store?.setItem(KEY, JSON.stringify({ version, draft }));
  } catch {
    // Private mode or full storage: the page still works, the draft just is not kept across navigation.
  }
}

export function restoreSettingsDraft(version: string, store: DraftStorage | null = storage()): ProfileUpdate | null {
  try {
    const raw = store?.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { version?: unknown; draft?: unknown };
    return parsed.version === version && isProfileUpdate(parsed.draft) ? parsed.draft : null;
  } catch {
    return null;
  }
}

export function forgetSettingsDraft(store: DraftStorage | null = storage()): void {
  try {
    store?.removeItem(KEY);
  } catch {
    // Nothing to clean up when storage is unavailable.
  }
}
