import { describe, expect, it } from "vitest";

import { initialProfile } from "./preferencesClient.js";
import { forgetSettingsDraft, hasUnsavedChanges, rememberSettingsDraft, restoreSettingsDraft } from "./settingsDraft.js";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const saved = { ...initialProfile, appliances: ["stove" as const, "oven" as const], allergens: ["soy" as const] };

describe("hasUnsavedChanges", () => {
  it("sees a changed value", () => {
    expect(hasUnsavedChanges({ ...saved, maxCookingMinutes: 45 }, saved)).toBe(true);
    expect(hasUnsavedChanges({ ...saved }, saved)).toBe(false);
  });

  it("ignores the order of toggled options: off and on again is not a change", () => {
    expect(hasUnsavedChanges({ ...saved, appliances: ["oven", "stove"] }, saved)).toBe(false);
  });
});

describe("settings draft kept for this tab", () => {
  it("restores the draft of the same profile version", () => {
    const store = memoryStorage();
    const draft = { ...saved, servings: 5 };
    rememberSettingsDraft("v1", draft, store);
    expect(restoreSettingsDraft("v1", store)).toEqual(draft);
  });

  it("drops a draft made for an older profile version", () => {
    const store = memoryStorage();
    rememberSettingsDraft("v1", { ...saved, servings: 5 }, store);
    expect(restoreSettingsDraft("v2", store)).toBeNull();
  });

  it("rejects a broken or foreign value instead of crashing the page", () => {
    const store = memoryStorage();
    store.setItem("cooksi.settings.draft", JSON.stringify({ version: "v1", draft: { servings: "lots" } }));
    expect(restoreSettingsDraft("v1", store)).toBeNull();
    store.setItem("cooksi.settings.draft", "{not json");
    expect(restoreSettingsDraft("v1", store)).toBeNull();
  });

  it("forgets the draft after save or cancel", () => {
    const store = memoryStorage();
    rememberSettingsDraft("v1", saved, store);
    forgetSettingsDraft(store);
    expect(restoreSettingsDraft("v1", store)).toBeNull();
  });

  it("keeps working when storage is blocked", () => {
    const blocked = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); },
      removeItem: () => { throw new Error("blocked"); },
    };
    expect(() => rememberSettingsDraft("v1", saved, blocked)).not.toThrow();
    expect(restoreSettingsDraft("v1", blocked)).toBeNull();
    expect(() => forgetSettingsDraft(blocked)).not.toThrow();
  });
});
