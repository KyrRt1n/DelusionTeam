import { describe, expect, it } from "vitest";

import { ALLERGEN_VALUES } from "../../domain/profile/types.js";
import { checkAllergen } from "../../domain/allergens/allergenCheck.js";
import { baseUnitOf } from "../../domain/catalog/packages.js";
import { RECIPES } from "../../domain/planning/recipes.js";
import { TRUSTED_RECIPE_HOSTS } from "../recipes/jsonLdRecipe.js";
import { MOCK_PRODUCTS } from "./mockCatalogData.js";

// Every recipe must be plannable on the demo catalog: a missing or unit-incompatible product would
// silently turn into "Немає в магазині" in the shopping list.
const productsFor = (canonicalName: string) => MOCK_PRODUCTS.filter((product) => product.matches.includes(canonicalName));

describe("recipe templates vs. the mock catalog", () => {
  it("have unique ids and titles", () => {
    expect(new Set(RECIPES.map((recipe) => recipe.id)).size).toBe(RECIPES.length);
    expect(new Set(RECIPES.map((recipe) => recipe.title)).size).toBe(RECIPES.length);
  });

  for (const recipe of RECIPES) {
    describe(recipe.id, () => {
      it("has a product with a compatible unit for every ingredient, in stock or replaceable", () => {
        for (const ingredient of recipe.ingredients) {
          const unit = baseUnitOf(ingredient.unit);
          const matching = productsFor(ingredient.canonicalName).filter((product) => baseUnitOf(product.packageUnit) === unit);
          expect(matching, `${recipe.id}: ${ingredient.canonicalName}`).not.toHaveLength(0);
          // out of stock is a deliberate demo case (canned tuna) only when a same-category analogue is in stock
          const categories = new Set(matching.map((product) => product.category));
          const available = MOCK_PRODUCTS.filter(
            (product) => product.inStock && categories.has(product.category) && baseUnitOf(product.packageUnit) === unit,
          );
          expect(available, `${recipe.id}: nothing in stock for ${ingredient.canonicalName}`).not.toHaveLength(0);
        }
      });

      it("declares every allergen its directly matched products contain", () => {
        const products = recipe.ingredients.flatMap((ingredient) => productsFor(ingredient.canonicalName));
        for (const allergen of ALLERGEN_VALUES) {
          const contained = products.filter((product) => checkAllergen(allergen, product) === "contains");
          if (contained.length > 0) {
            expect(recipe.containsAllergens, `${recipe.id}: ${allergen} in ${contained.map((p) => p.name).join(", ")}`).toContain(allergen);
          }
        }
      });

      it("has positive amounts, steps and a realistic cooking time", () => {
        expect(recipe.steps.length).toBeGreaterThan(0);
        expect(recipe.minutes).toBeGreaterThan(0);
        for (const ingredient of recipe.ingredients) expect(ingredient.amountPerServing).toBeGreaterThan(0);
      });

      if (recipe.attribution) {
        it("links its source to an https page of a trusted recipe site", () => {
          const url = new URL(recipe.attribution!.url);
          expect(url.protocol).toBe("https:");
          expect(TRUSTED_RECIPE_HOSTS).toContain(url.hostname.replace(/^www\./, ""));
          expect(recipe.attribution!.name.length).toBeGreaterThan(0);
        });
      }
    });
  }
});
