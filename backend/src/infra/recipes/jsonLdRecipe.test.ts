import { describe, expect, it } from "vitest";
import { buildRecipeDraft, extractRecipeJsonLd, parseIngredientLine, parseIsoDurationMinutes } from "./jsonLdRecipe.js";

// Hand-written fixture in the shape klopotenko.com and other WordPress recipe sites emit.
const recipe = {
  "@type": "Recipe",
  name: "Тестова курка з вершками",
  recipeYield: "4",
  totalTime: "PT1H10M",
  recipeIngredient: ["1,5 кг курячих стегон", "250 мл вершків 20 %", "4 зубчики часнику", "сіль до смаку"],
  recipeInstructions: [
    { "@type": "HowToStep", text: "Обсмажте курку на пательні." },
    { "@type": "HowToSection", itemListElement: [{ "@type": "HowToStep", text: "Запікайте в духовці 40 хвилин." }] },
  ],
};
const page = (jsonLd: unknown) =>
  `<html><head><script type="application/ld+json">{broken</script>` +
  `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script></head></html>`;

describe("extractRecipeJsonLd", () => {
  it("finds a Recipe inside @graph and skips broken blocks", () => {
    const found = extractRecipeJsonLd(page({ "@graph": [{ "@type": "WebPage" }, recipe] }));
    expect(found?.name).toBe("Тестова курка з вершками");
  });

  it("returns null when the page has no valid Recipe", () => {
    expect(extractRecipeJsonLd(page({ "@type": "Article", name: "x" }))).toBeNull();
    expect(extractRecipeJsonLd(page({ ...recipe, recipeIngredient: [] }))).toBeNull();
  });
});

describe("parseIsoDurationMinutes", () => {
  it.each([
    ["PT1H10M", 70],
    ["PT25M", 25],
    ["PT2H", 120],
    ["P1DT0M", 1440],
    ["", null],
    ["soon", null],
    [undefined, null],
  ])("%s -> %s", (value, minutes) => expect(parseIsoDurationMinutes(value)).toBe(minutes));
});

describe("parseIngredientLine", () => {
  it("parses decimal commas and metric units", () => {
    expect(parseIngredientLine("1,5 кг цілої курки")).toMatchObject({ amount: 1.5, unit: "kg", name: "цілої курки", approximate: false });
    expect(parseIngredientLine("250 мл молока")).toMatchObject({ amount: 250, unit: "ml", name: "молока" });
    expect(parseIngredientLine("15 г масла")).toMatchObject({ amount: 15, unit: "g", name: "масла" });
  });

  it("counts pieces and cloves", () => {
    expect(parseIngredientLine("4 зубчики часнику")).toMatchObject({ amount: 4, unit: "pcs", name: "часнику" });
    expect(parseIngredientLine("1 зуб. часнику")).toMatchObject({ amount: 1, unit: "pcs", name: "часнику" });
    expect(parseIngredientLine("3 яйця")).toMatchObject({ amount: 3, unit: "pcs", name: "яйця" });
  });

  it("converts spoons to approximate millilitres, including unicode fractions", () => {
    expect(parseIngredientLine("½ ч. л. меленого перцю")).toMatchObject({ amount: 2.5, unit: "ml", approximate: true, name: "меленого перцю" });
    expect(parseIngredientLine("1,5 ст. л. аджики (для натирання)")).toMatchObject({ amount: 22.5, unit: "ml", name: "аджики" });
  });

  it("takes the upper bound of a range and marks it approximate", () => {
    expect(parseIngredientLine("2–3 гілочки петрушки (за бажанням)")).toMatchObject({
      amount: 3,
      unit: "pcs",
      name: "петрушки",
      optional: true,
      approximate: true,
    });
  });

  it("leaves 'to taste' lines without an amount", () => {
    expect(parseIngredientLine("сіль до смаку")).toMatchObject({ amount: null, unit: null, name: "сіль" });
  });
});

describe("buildRecipeDraft", () => {
  it("builds a draft with servings, minutes, flattened steps and keyword hints", () => {
    const draft = buildRecipeDraft(page(recipe), "https://example.test/r");
    expect(draft).toMatchObject({
      sourceUrl: "https://example.test/r",
      servings: 4,
      minutes: 70,
      referenceSteps: ["Обсмажте курку на пательні.", "Запікайте в духовці 40 хвилин."],
      applianceHints: ["oven", "stove"],
      allergenHints: ["lactose"],
    });
    expect(draft?.ingredients).toHaveLength(4);
  });

  it("falls back to cook + prep time when totalTime is missing", () => {
    const draft = buildRecipeDraft(page({ ...recipe, totalTime: undefined, cookTime: "PT20M", prepTime: "PT10M" }), "https://example.test/r");
    expect(draft?.minutes).toBe(30);
  });
});
