import { describe, expect, it } from "vitest";
import { assessAllergenRisk, checkAllergen, hasDirectConflict } from "./allergenCheck.js";

describe("checkAllergen", () => {
  it("finds an allergen named in the composition", () => {
    expect(checkAllergen("gluten", { name: "Філе в паніровці", composition: "філе куряче, борошно пшеничне, сіль" })).toBe("contains");
    expect(checkAllergen("eggs", { name: "Млинці", composition: "борошно, яйце куряче, молоко" })).toBe("contains");
    expect(checkAllergen("lactose", { name: "Сир", composition: "молоко коровʼяче нормалізоване, закваска" })).toBe("contains");
  });

  it("finds an allergen named in the product name even without a composition", () => {
    expect(checkAllergen("lactose", { name: "Молоко 2,5%, 900 мл", composition: null })).toBe("contains");
    expect(checkAllergen("seafood", { name: "Тунець консервований", composition: null })).toBe("contains");
  });

  it("AC-US-5.5-02: a 'may contain traces' clause is a possible trace, not a direct conflict", () => {
    const buckwheat = { name: "Крупа гречана", composition: "крупа гречана ядриця. Може містити сліди глютену" };
    expect(checkAllergen("gluten", buckwheat)).toBe("may_contain");
    expect(hasDirectConflict(["gluten"], buckwheat)).toBe(false);
  });

  it("AC-US-5.5-01: a missing composition is unknown, never 'absent'", () => {
    expect(checkAllergen("gluten", { name: "Зелень", composition: null })).toBe("unknown");
    expect(checkAllergen("gluten", { name: "Зелень", composition: "   " })).toBe("unknown");
  });

  it("does not treat a negated mention ('без лактози') as a conflict", () => {
    expect(checkAllergen("lactose", { name: "Напій вівсяний", composition: "вода, овес, без лактози" })).toBe("absent");
  });

  it("does not match a stem inside another word", () => {
    // "риб" inside "грибний" and "сир" inside "сироп" are not fish or cheese
    expect(checkAllergen("seafood", { name: "Суп грибний", composition: "гриби, картопля" })).toBe("absent");
    expect(checkAllergen("lactose", { name: "Сироп кленовий", composition: "сироп кленовий" })).toBe("absent");
  });

  it("cannot recognize the free 'other' allergen automatically", () => {
    expect(checkAllergen("other", { name: "Будь-що", composition: "вода" })).toBe("unknown");
  });
});

describe("assessAllergenRisk", () => {
  it("is none_detected without selected allergens", () => {
    expect(assessAllergenRisk([], null)).toEqual({ status: "none_detected", relevantAllergens: [], warningReasons: [] });
  });

  it("warns that an unmatched product cannot be checked", () => {
    expect(assessAllergenRisk(["gluten"], null)).toEqual({
      status: "warning",
      relevantAllergens: ["gluten"],
      warningReasons: ["product_not_matched"],
    });
  });

  it("AC-US-5.5-01: warns about a missing composition", () => {
    expect(assessAllergenRisk(["gluten", "eggs"], { name: "Зелень", composition: null })).toEqual({
      status: "warning",
      relevantAllergens: ["gluten", "eggs"],
      warningReasons: ["composition_missing"],
    });
  });

  it("AC-US-5.5-02: warns about possible traces without rejecting the product", () => {
    expect(assessAllergenRisk(["gluten"], { name: "Крупа гречана", composition: "гречка. Може містити сліди глютену" })).toEqual({
      status: "warning",
      relevantAllergens: ["gluten"],
      warningReasons: ["possible_trace"],
    });
  });

  it("is none_detected when the composition is known and clean", () => {
    expect(assessAllergenRisk(["gluten"], { name: "Рис", composition: "рис круглозерний" }).status).toBe("none_detected");
  });
});

describe("keyword coverage (review findings)", () => {
  it.each([
    ["seafood", "Філе хека", "хек тихоокеанський"],
    ["seafood", "Сьомга слабосолона", "сьомга, сіль"],
    ["seafood", "Тріска", "тріска атлантична"],
    ["eggs", "Омлет", "молоко, 5 яєць, сіль"],
    ["eggs", "Майонез", "олія, жовток яєчний"],
    ["lactose", "Соус", "вершки, на основі сиру твердого"],
    ["lactose", "Сирники", "сир кисломолочний, борошно"],
  ] as const)("%s is found in %s", (allergen, name, composition) => {
    expect(checkAllergen(allergen, { name, composition })).toBe("contains");
  });

  it("whole-word forms do not match other words", () => {
    expect(checkAllergen("lactose", { name: "Сироп", composition: "сироп цукровий, сирий цукор" })).toBe("absent");
    expect(checkAllergen("eggs", { name: "Перець", composition: "перець жовтий" })).toBe("absent");
  });
});

describe("English allergen terms and trace markers", () => {
  it.each([
    ["peanuts", "Peanut butter", "roasted peanuts, salt"],
    ["tree_nuts", "Granola", "oats, honey, almonds, hazelnuts"],
    ["lactose", "Creamy pasta", "milk, cream, butter, parmesan cheese"],
    ["gluten", "Wholegrain bread", "wheat flour, rye, barley malt"],
    ["seafood", "Fish fillet", "atlantic salmon, shrimp, cod"],
    ["eggs", "Classic mayo", "sunflower oil, egg yolk, mustard"],
    ["soy", "Vegan tofu", "water, soybeans, soy lecithin"],
  ] as const)("%s is found in English product %s", (allergen, name, composition) => {
    expect(checkAllergen(allergen, { name, composition })).toBe("contains");
  });

  it("detects English 'may contain / traces' clauses as may_contain without direct conflict", () => {
    const chocolate = { name: "Dark chocolate", composition: "cocoa mass, sugar. May contain traces of tree nuts and milk" };
    expect(checkAllergen("tree_nuts", chocolate)).toBe("may_contain");
    expect(checkAllergen("lactose", chocolate)).toBe("may_contain");
    expect(hasDirectConflict(["tree_nuts", "lactose"], chocolate)).toBe(false);
    expect(assessAllergenRisk(["tree_nuts"], chocolate)).toEqual({
      status: "warning",
      relevantAllergens: ["tree_nuts"],
      warningReasons: ["possible_trace"],
    });

    const buckwheat = { name: "Buckwheat groats", composition: "buckwheat, traces of gluten" };
    expect(checkAllergen("gluten", buckwheat)).toBe("may_contain");
  });

  it("does not trigger false positives on English lookalike words or negated claims", () => {
    expect(checkAllergen("eggs", { name: "Grilled eggplant", composition: "eggplant, olive oil" })).toBe("absent");
    expect(checkAllergen("tree_nuts", { name: "Spiced pumpkin", composition: "butternut squash, nutmeg, coconut" })).toBe("absent");
    expect(checkAllergen("gluten", { name: "Goat stew", composition: "goat meat, rosemary, carrots" })).toBe("absent");
    expect(checkAllergen("lactose", { name: "Oat drink", composition: "water, rice, lactose-free, without milk" })).toBe("absent");
  });

  it("negates '-free' only at a word boundary, not when continuing into another word", () => {
    expect(checkAllergen("lactose", { name: "Oat drink", composition: "water, milk-free base" })).toBe("absent");
    expect(checkAllergen("lactose", { name: "Dessert", composition: "milk-freezed cream" })).toBe("contains");
    expect(checkAllergen("gluten", { name: "Snack", composition: "gluten-freeform mix" })).toBe("contains");
  });
});
