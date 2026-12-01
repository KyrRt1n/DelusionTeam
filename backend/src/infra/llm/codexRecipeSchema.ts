import { z } from "zod";

import { ALLERGEN_VALUES, APPLIANCE_VALUES } from "../../domain/profile/types.js";

const MEAL_SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;
const UNITS = ["g", "kg", "ml", "l", "pcs"] as const;
const cyrillic = /[А-ЯІЇЄҐа-яіїєґ]/u;

const ingredient = z.object({
  canonicalName: z.string().trim().min(1).max(120),
  amountPerServing: z.number().finite().positive(),
  unit: z.enum(UNITS),
  optional: z.boolean(),
}).strict();

const recipe = z.object({
  title: z.string().trim().min(1).max(120).regex(cyrillic),
  mealSlot: z.enum(MEAL_SLOTS),
  requiredAppliances: z.array(z.enum(APPLIANCE_VALUES)).max(APPLIANCE_VALUES.length),
  minutes: z.number().int().positive(),
  ingredients: z.array(ingredient).min(1).max(20),
  steps: z.array(z.string().trim().min(1).max(500).regex(cyrillic)).min(1).max(20),
  containsAllergens: z.array(z.enum(ALLERGEN_VALUES)).max(ALLERGEN_VALUES.length),
}).strict();

export const recipeDraftSchema = z.object({
  recipes: z.array(recipe).min(1).max(2),
}).strict();

export const storedRecipeSchema = recipe.extend({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(120),
  steps: z.array(z.string().trim().min(1).max(500)).min(1).max(20),
  ingredients: z.array(ingredient.partial({ optional: true })).min(1).max(20),
});

function object(properties: Record<string, unknown>) {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}

export const recipeDraftJsonSchema = (count: number) => object({
  recipes: {
    type: "array",
    minItems: count,
    maxItems: count,
    items: object({
      title: { type: "string" },
      mealSlot: { type: "string", enum: MEAL_SLOTS },
      requiredAppliances: { type: "array", items: { type: "string", enum: APPLIANCE_VALUES } },
      minutes: { type: "integer" },
      ingredients: {
        type: "array",
        items: object({
          canonicalName: { type: "string" },
          amountPerServing: { type: "number" },
          unit: { type: "string", enum: UNITS },
          optional: { type: "boolean" },
        }),
      },
      steps: { type: "array", items: { type: "string" } },
      containsAllergens: { type: "array", items: { type: "string", enum: ALLERGEN_VALUES } },
    }),
  },
});
