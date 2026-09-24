export type Appliance =
  | "stove"
  | "oven"
  | "microwave"
  | "slow_cooker"
  | "air_fryer"
  | "kettle"
  | "blender"
  | "fridge";

/**
 * COOKBOOK_CONSTRAINTS.md section 4 does not define an exhaustive allergen list.
 * This standard major-food-allergen list is provisional and must be agreed with
 * the product owner.
 */
export type Allergen =
  | "celery"
  | "gluten"
  | "crustaceans"
  | "eggs"
  | "fish"
  | "lupin"
  | "milk"
  | "molluscs"
  | "mustard"
  | "peanuts"
  | "sesame"
  | "soy"
  | "sulphites"
  | "tree_nuts";

export type Unit = "g" | "kg" | "ml" | "l" | "pcs";

export interface Dish {
  dishId: string;
  requiredAppliances: Appliance[];
  minutes: number;
  ingredients: Array<{
    canonicalName: string;
    amount: number;
    unit: Unit;
  }>;
  containsAllergens: Allergen[];
}

export interface MealPlanDraft {
  dishes: Dish[];
}

export interface PlanConstraints {
  appliances: Appliance[];
  allergens: Allergen[];
  exclusions: string[];
}

export interface ValidationViolation {
  dishId: string;
  rule: "appliance" | "allergen" | "exclusion";
  message: string;
}
