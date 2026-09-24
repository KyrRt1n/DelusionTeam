import type {
  Dish,
  MealPlanDraft,
  PlanConstraints,
  ValidationViolation,
} from "./types.js";

export class ConstraintValidator {
  validate(
    draft: MealPlanDraft,
    constraints: PlanConstraints,
  ): { dishId: string; violations: ValidationViolation[] }[] {
    return draft.dishes.map((dish) => ({
      dishId: dish.dishId,
      violations: [
        ...this.checkAppliances(dish, constraints),
        ...this.checkDeclaredAllergens(dish, constraints),
        ...this.checkExclusions(dish, constraints),
      ],
    }));
  }

  checkAppliances(
    dish: Dish,
    constraints: PlanConstraints,
  ): ValidationViolation[] {
    const availableAppliances = new Set(constraints.appliances);
    const missingAppliances = dish.requiredAppliances.filter(
      (appliance) => !availableAppliances.has(appliance),
    );

    if (missingAppliances.length === 0) {
      return [];
    }

    return [
      {
        dishId: dish.dishId,
        rule: "appliance",
        message: `Missing required appliances: ${missingAppliances.join(", ")}`,
      },
    ];
  }

  checkDeclaredAllergens(
    dish: Dish,
    constraints: PlanConstraints,
  ): ValidationViolation[] {
    const userAllergens = new Set(constraints.allergens);
    const declaredAllergens = dish.containsAllergens.filter((allergen) =>
      userAllergens.has(allergen),
    );

    if (declaredAllergens.length === 0) {
      return [];
    }

    return [
      {
        dishId: dish.dishId,
        rule: "allergen",
        message: `Dish declares user allergens: ${declaredAllergens.join(", ")}`,
      },
    ];
  }

  checkExclusions(
    dish: Dish,
    constraints: PlanConstraints,
  ): ValidationViolation[] {
    const matchingIngredients = dish.ingredients.filter((ingredient) =>
      constraints.exclusions.some((exclusion) =>
        // Substring matching follows the section 4 pseudocode, so "mushrooms" also blocks "portobello mushrooms".
        ingredient.canonicalName.toLowerCase().includes(exclusion.toLowerCase()),
      ),
    );

    if (matchingIngredients.length === 0) {
      return [];
    }

    return [
      {
        dishId: dish.dishId,
        rule: "exclusion",
        message: `Dish contains excluded ingredients: ${matchingIngredients
          .map((ingredient) => ingredient.canonicalName)
          .join(", ")}`,
      },
    ];
  }
}
