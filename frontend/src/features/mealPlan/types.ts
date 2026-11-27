import type { ProfileUpdate } from "../preferences/preferencesClient.js";

export type MealPlanForm = {
  /** branchId from GET /api/branches; empty until the user picks a store. */
  storeId: string;
  /** Display snapshot of the chosen branch for the review step. */
  storeName: string;
  storeMeta: string;
  /** Catalog the branch came from; a branch id of one catalog means nothing to the other. */
  storeProvider: "mock" | "silpo" | null;
  appliances: string[];
  budget: number;
  servings: number;
  maxMinutes: number;
  allergens: ProfileUpdate["allergens"];
  exclusions: string[];
};

export type DemoProductIcon = "poultry" | "grain" | "vegetables" | "oil" | "egg" | "fish" | "greens" | "tomato" | "spices";

export type DemoProduct = {
  icon: DemoProductIcon;
  name: string;
  meta: string;
  price: number;
};
