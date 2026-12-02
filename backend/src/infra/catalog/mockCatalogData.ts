// Local mock catalog used when CATALOG_PROVIDER=mock (or when the user has not linked Silpo).
// Product names, package sizes, prices, nutrition and compositions are illustrative (modelled on a
// Ukrainian supermarket label), not live store data; the UI marks plans built from it as demo data.
// Deliberate edge cases for demos and tests:
// - canned tuna is out of stock -> automatic replacement (AC-US-6.3-01);
// - a breaded chicken fillet is the cheapest fillet but contains gluten and eggs (AC-US-6.3-02);
// - greens and bananas have no replacement at all (AC-US-6.3-03);
// - greens have no nutrition and milk/greens have no composition (US-5.4, US-5.5);
// - buckwheat "may contain traces of gluten" (AC-US-5.5-02).
// - long-grain rice 400 g is a cheaper rice analogue, so an over-budget rice dish can be cheapened (US-6.3).

import type { Branch, NutritionInfo, Unit } from "../../domain/ports/StoreCatalogPort.js";

export interface MockProduct {
  providerProductId: string;
  name: string;
  /**
   * products of one category may substitute each other (findReplacements), so a category holds only real
   * analogues of one food (US-6.3): fillet with fillet, never fillet with wings or rice with buckwheat
   */
  category: string;
  /** canonical ingredient names this product can fulfil */
  matches: readonly string[];
  packageSize: number;
  packageUnit: Unit;
  /** price of one package, hryvnia */
  price: number;
  inStock: boolean;
  /** branches where the product is not sold at all */
  unavailableAtBranches?: readonly string[];
  /** per 100 g / 100 ml as printed on the label; null = the store has no data */
  nutritionPer100g: NutritionInfo | null;
  /** label composition; null = the store has no data */
  composition: string | null;
}

const n = (kcal: number, proteinG: number, fatG: number, carbsG: number): NutritionInfo => ({ kcal, proteinG, fatG, carbsG });

export const MOCK_BRANCHES: readonly Branch[] = [
  {
    branchId: "vasylkivska",
    displayName: "Сільпо, вул. Велика Васильківська",
    cityOrDistrict: "Голосіївський район",
    deliveryTypes: ["pickup"],
  },
  {
    branchId: "antonovycha",
    displayName: "Сільпо, вул. Антоновича",
    cityOrDistrict: "Печерський район",
    deliveryTypes: ["pickup"],
  },
  {
    branchId: "sahaidachnoho",
    displayName: "Сільпо, вул. Петра Сагайдачного, 41",
    cityOrDistrict: "Подільський район",
    deliveryTypes: ["pickup"],
  },
];

export const MOCK_PRODUCTS: readonly MockProduct[] = [
  { providerProductId: "mock-chicken-fillet-500", name: "Філе куряче охолоджене, 500 г", category: "poultry-fillet", matches: ["куряче філе"], packageSize: 500, packageUnit: "g", price: 99.9, inStock: true, nutritionPer100g: n(110, 23.1, 1.9, 0), composition: "філе куряче охолоджене" },
  { providerProductId: "mock-chicken-fillet-1000", name: "Філе куряче охолоджене, 1 кг", category: "poultry-fillet", matches: ["куряче філе"], packageSize: 1, packageUnit: "kg", price: 189.9, inStock: true, nutritionPer100g: n(110, 23.1, 1.9, 0), composition: "філе куряче охолоджене" },
  { providerProductId: "mock-chicken-fillet-organic-500", name: "Філе куряче органічне, 500 г", category: "poultry-fillet", matches: ["куряче філе"], packageSize: 500, packageUnit: "g", price: 135, inStock: false, nutritionPer100g: n(113, 23.6, 1.9, 0), composition: "філе куряче органічне охолоджене" },
  { providerProductId: "mock-turkey-fillet-450", name: "Філе індички охолоджене, 450 г", category: "poultry-fillet", matches: [], packageSize: 450, packageUnit: "g", price: 105, inStock: true, nutritionPer100g: n(112, 24, 1.5, 0), composition: "філе індиче охолоджене" },
  { providerProductId: "mock-chicken-thigh-450", name: "Стегно куряче без кістки, 450 г", category: "poultry-thigh", matches: ["курячі стегна"], packageSize: 450, packageUnit: "g", price: 89, inStock: true, nutritionPer100g: n(185, 18, 12.5, 0), composition: "стегно куряче без кістки охолоджене" },
  { providerProductId: "mock-chicken-thigh-1000", name: "Стегна курячі охолоджені, 1 кг", category: "poultry-thigh", matches: ["курячі стегна"], packageSize: 1, packageUnit: "kg", price: 129, inStock: true, nutritionPer100g: n(185, 18, 12.5, 0), composition: "стегна курячі охолоджені" },
  { providerProductId: "mock-buckwheat-400", name: "Крупа гречана, 400 г", category: "buckwheat", matches: ["гречана крупа"], packageSize: 400, packageUnit: "g", price: 32, inStock: true, nutritionPer100g: n(313, 12.6, 3.3, 62.1), composition: "крупа гречана ядриця. Може містити сліди глютену" },
  { providerProductId: "mock-buckwheat-800", name: "Крупа гречана, 800 г", category: "buckwheat", matches: ["гречана крупа"], packageSize: 800, packageUnit: "g", price: 54.5, inStock: true, nutritionPer100g: n(313, 12.6, 3.3, 62.1), composition: "крупа гречана ядриця. Може містити сліди глютену" },
  { providerProductId: "mock-rice-900", name: "Рис круглозерний, 900 г", category: "rice", matches: ["рис"], packageSize: 900, packageUnit: "g", price: 58, inStock: true, nutritionPer100g: n(344, 6.7, 0.7, 78.9), composition: "рис круглозерний шліфований" },
  { providerProductId: "mock-rice-long-400", name: "Рис довгозерний, 400 г", category: "rice", matches: [], packageSize: 400, packageUnit: "g", price: 32, inStock: true, nutritionPer100g: n(350, 7, 0.6, 78), composition: "рис довгозерний шліфований" },
  { providerProductId: "mock-pasta-400", name: "Макарони спагеті, 400 г", category: "pasta", matches: ["макарони"], packageSize: 400, packageUnit: "g", price: 36, inStock: true, nutritionPer100g: n(350, 12, 1.5, 71), composition: "борошно з твердих сортів пшениці, вода" },
  { providerProductId: "mock-oats-500", name: "Пластівці вівсяні, 500 г", category: "cereal", matches: ["вівсяні пластівці"], packageSize: 500, packageUnit: "g", price: 45, inStock: true, nutritionPer100g: n(366, 12.3, 6.1, 59.5), composition: "пластівці вівсяні. Може містити сліди горіхів" },
  { providerProductId: "mock-veg-mix-400", name: "Суміш овочева заморожена, 400 г", category: "frozen-vegetables", matches: ["овочева суміш"], packageSize: 400, packageUnit: "g", price: 62, inStock: true, nutritionPer100g: n(40, 2, 0.3, 7), composition: "броколі, цвітна капуста, морква, квасоля стручкова" },
  { providerProductId: "mock-potato-1", name: "Картопля, 1 кг", category: "potatoes", matches: ["картопля"], packageSize: 1, packageUnit: "kg", price: 22, inStock: true, nutritionPer100g: n(77, 2, 0.4, 16.3), composition: "картопля" },
  { providerProductId: "mock-potato-2", name: "Картопля, 2 кг", category: "potatoes", matches: ["картопля"], packageSize: 2, packageUnit: "kg", price: 40, inStock: true, nutritionPer100g: n(77, 2, 0.4, 16.3), composition: "картопля" },
  { providerProductId: "mock-tomato-425", name: "Томати у власному соку, 425 г", category: "canned-tomatoes", matches: ["томати у власному соку"], packageSize: 425, packageUnit: "g", price: 58, inStock: true, nutritionPer100g: n(20, 1.1, 0.1, 3.5), composition: "томати очищені, томатний сік, регулятор кислотності лимонна кислота" },
  { providerProductId: "mock-tuna-185", name: "Тунець консервований у власному соку, 185 г", category: "canned-fish", matches: ["тунець консервований"], packageSize: 185, packageUnit: "g", price: 99, inStock: false, nutritionPer100g: n(96, 21, 1, 0), composition: "тунець, вода, сіль" },
  { providerProductId: "mock-herbs-50", name: "Зелень (кріп, петрушка), 50 г", category: "greens", matches: ["зелень"], packageSize: 50, packageUnit: "g", price: 22, inStock: true, unavailableAtBranches: ["antonovycha"], nutritionPer100g: null, composition: null },
  { providerProductId: "mock-oil-850", name: "Олія соняшникова рафінована, 850 мл", category: "oil", matches: ["соняшникова олія"], packageSize: 850, packageUnit: "ml", price: 69.9, inStock: true, nutritionPer100g: n(899, 0, 99.9, 0), composition: "олія соняшникова рафінована дезодорована" },
  { providerProductId: "mock-oil-1000", name: "Олія соняшникова рафінована, 1 л", category: "oil", matches: ["соняшникова олія"], packageSize: 1, packageUnit: "l", price: 79, inStock: true, nutritionPer100g: n(899, 0, 99.9, 0), composition: "олія соняшникова рафінована дезодорована" },
  { providerProductId: "mock-eggs-10", name: "Яйця курячі С1, 10 шт", category: "eggs", matches: ["яйця курячі"], packageSize: 10, packageUnit: "pcs", price: 72, inStock: true, nutritionPer100g: n(157, 12.7, 11.5, 0.7), composition: "яйця курячі харчові столові" },
  { providerProductId: "mock-eggs-20", name: "Яйця курячі С1, 20 шт", category: "eggs", matches: ["яйця курячі"], packageSize: 20, packageUnit: "pcs", price: 138, inStock: true, nutritionPer100g: n(157, 12.7, 11.5, 0.7), composition: "яйця курячі харчові столові" },
  { providerProductId: "mock-cottage-350", name: "Сир кисломолочний 5%, 350 г", category: "cottage-cheese", matches: ["сир кисломолочний"], packageSize: 350, packageUnit: "g", price: 79, inStock: true, nutritionPer100g: n(121, 17, 5, 1.8), composition: "молоко коровʼяче нормалізоване, закваска молочнокисла, фермент" },
  { providerProductId: "mock-cottage-500", name: "Сир кисломолочний 5%, 500 г", category: "cottage-cheese", matches: ["сир кисломолочний"], packageSize: 500, packageUnit: "g", price: 108, inStock: true, nutritionPer100g: n(121, 17, 5, 1.8), composition: "молоко коровʼяче нормалізоване, закваска молочнокисла, фермент" },
  { providerProductId: "mock-yogurt-270", name: "Йогурт натуральний 2%, 270 г", category: "yogurt", matches: ["йогурт натуральний"], packageSize: 270, packageUnit: "g", price: 38, inStock: true, nutritionPer100g: n(60, 4.3, 2, 6.2), composition: "молоко нормалізоване, закваска йогуртова" },
  { providerProductId: "mock-milk-900", name: "Молоко 2,5%, 900 мл", category: "milk", matches: ["молоко"], packageSize: 900, packageUnit: "ml", price: 46, inStock: true, nutritionPer100g: n(52, 2.8, 2.5, 4.7), composition: null },
  { providerProductId: "mock-champignons-400", name: "Печериці свіжі, 400 г", category: "mushrooms", matches: ["печериці"], packageSize: 400, packageUnit: "g", price: 59, inStock: true, nutritionPer100g: n(27, 4.3, 1, 0.1), composition: "печериці свіжі" },
  { providerProductId: "mock-onion-1", name: "Цибуля ріпчаста, 1 кг", category: "onion", matches: ["цибуля ріпчаста"], packageSize: 1, packageUnit: "kg", price: 19, inStock: true, nutritionPer100g: n(41, 1.4, 0.2, 8.2), composition: "цибуля ріпчаста" },
  { providerProductId: "mock-carrot-1", name: "Морква, 1 кг", category: "root-vegetables", matches: ["морква"], packageSize: 1, packageUnit: "kg", price: 18, inStock: true, nutritionPer100g: n(35, 1.3, 0.1, 6.9), composition: "морква" },
  { providerProductId: "mock-flour-1", name: "Борошно пшеничне вищого ґатунку, 1 кг", category: "flour", matches: ["борошно пшеничне"], packageSize: 1, packageUnit: "kg", price: 29, inStock: true, nutritionPer100g: n(334, 10.3, 1.1, 70), composition: "борошно пшеничне хлібопекарське вищого ґатунку" },
  { providerProductId: "mock-hake-500", name: "Філе хека заморожене, 500 г", category: "fish", matches: ["філе хека"], packageSize: 500, packageUnit: "g", price: 149, inStock: true, nutritionPer100g: n(86, 16.6, 2.2, 0), composition: "філе хека заморожене" },
  { providerProductId: "mock-cucumber-500", name: "Огірки короткоплідні, 500 г", category: "cucumbers", matches: ["огірки"], packageSize: 500, packageUnit: "g", price: 45, inStock: true, nutritionPer100g: n(15, 0.8, 0.1, 2.8), composition: "огірки свіжі" },
  { providerProductId: "mock-tomato-fresh-500", name: "Помідори червоні, 500 г", category: "tomatoes", matches: ["помідори"], packageSize: 500, packageUnit: "g", price: 52, inStock: true, nutritionPer100g: n(20, 0.6, 0.2, 4.2), composition: "помідори свіжі" },
  // Products for the klopotenko.com-based recipes (ADR 0010).
  { providerProductId: "mock-butter-200", name: "Масло вершкове 82%, 200 г", category: "butter", matches: ["масло вершкове"], packageSize: 200, packageUnit: "g", price: 98, inStock: true, nutritionPer100g: n(748, 0.5, 82, 0.8), composition: "вершки пастеризовані" },
  { providerProductId: "mock-sour-cream-350", name: "Сметана 20%, 350 г", category: "sour-cream", matches: ["сметана"], packageSize: 350, packageUnit: "g", price: 52, inStock: true, nutritionPer100g: n(206, 2.8, 20, 3.2), composition: "вершки нормалізовані, закваска" },
  { providerProductId: "mock-chicken-wings-1000", name: "Крила курячі охолоджені, 1 кг", category: "poultry-wings", matches: ["курячі крильця"], packageSize: 1, packageUnit: "kg", price: 125, inStock: true, nutritionPer100g: n(186, 19.2, 12.2, 0), composition: "крила курячі охолоджені" },
  { providerProductId: "mock-soy-sauce-250", name: "Соус соєвий класичний, 250 мл", category: "sauce", matches: ["соєвий соус"], packageSize: 250, packageUnit: "ml", price: 49, inStock: true, nutritionPer100g: n(53, 6, 0, 7), composition: "вода, соєві боби, пшениця, сіль" },
  { providerProductId: "mock-honey-250", name: "Мед квітковий, 250 г", category: "honey", matches: ["мед"], packageSize: 250, packageUnit: "g", price: 89, inStock: true, nutritionPer100g: n(328, 0.8, 0, 81.5), composition: "мед натуральний квітковий" },
  { providerProductId: "mock-garlic-100", name: "Часник, 100 г", category: "garlic", matches: ["часник"], packageSize: 100, packageUnit: "g", price: 18, inStock: true, nutritionPer100g: n(149, 6.4, 0.5, 29.9), composition: "часник" },
  { providerProductId: "mock-milk-840g", name: "Молоко пастеризоване 2,5%, 840 г", category: "milk", matches: ["молоко"], packageSize: 840, packageUnit: "g", price: 52, inStock: true, nutritionPer100g: n(52, 2.8, 2.5, 4.7), composition: "молоко коровʼяче пастеризоване" },
  { providerProductId: "mock-toast-bread-350", name: "Хліб тостовий світлий нарізаний, 350 г", category: "bread", matches: ["хліб тостовий"], packageSize: 350, packageUnit: "g", price: 32, inStock: true, nutritionPer100g: n(265, 8, 3.5, 49), composition: "борошно пшеничне, вода, цукор, олія соняшникова, дріжджі, сіль" },
  { providerProductId: "mock-hard-cheese-160", name: "Сир твердий 50%, 160 г", category: "cheese", matches: ["сир твердий"], packageSize: 160, packageUnit: "g", price: 119, inStock: true, nutritionPer100g: n(356, 25, 28, 0), composition: "молоко коровʼяче нормалізоване, закваска, сичужний фермент, сіль" },
  { providerProductId: "mock-cream-200", name: "Вершки 20%, 200 г", category: "cream", matches: ["вершки"], packageSize: 200, packageUnit: "g", price: 59, inStock: true, nutritionPer100g: n(205, 2.8, 20, 3.7), composition: "вершки нормалізовані пастеризовані" },
  { providerProductId: "mock-lemon-200", name: "Лимон, 200 г", category: "citrus", matches: ["лимон"], packageSize: 200, packageUnit: "g", price: 18, inStock: true, nutritionPer100g: n(29, 1.1, 0.3, 9.3), composition: "лимон" },
  { providerProductId: "mock-breadcrumbs-170", name: "Сухарі панірувальні, 170 г", category: "breadcrumbs", matches: ["сухарі панірувальні"], packageSize: 170, packageUnit: "g", price: 37, inStock: true, nutritionPer100g: n(347, 9.7, 1.9, 72.5), composition: "борошно пшеничне, вода, дріжджі, сіль" },
  { providerProductId: "mock-red-lentils-350", name: "Сочевиця червона, 350 г", category: "legumes", matches: ["сочевиця червона"], packageSize: 350, packageUnit: "g", price: 59, inStock: true, nutritionPer100g: n(314, 24, 1.5, 50), composition: "сочевиця червона колота" },
  { providerProductId: "mock-canned-corn-340", name: "Кукурудза цукрова консервована, 340 г", category: "canned-corn", matches: ["кукурудза консервована"], packageSize: 340, packageUnit: "g", price: 45, inStock: true, nutritionPer100g: n(73, 2.5, 1, 13), composition: "кукурудза цукрова, вода, цукор, сіль" },
  { providerProductId: "mock-banana-1kg", name: "Банани, 1 кг", category: "fruit-by-weight", matches: ["банан"], packageSize: 1, packageUnit: "kg", price: 79, inStock: true, nutritionPer100g: n(89, 1.1, 0.3, 22.8), composition: "банан" },
  { providerProductId: "mock-parsley-70", name: "Петрушка, пучок 70 г", category: "parsley", matches: ["петрушка"], packageSize: 70, packageUnit: "g", price: 31, inStock: true, nutritionPer100g: n(36, 3, 0.8, 6.3), composition: "петрушка свіжа" },
  // Alternatives that only appear as replacements (they match no recipe ingredient directly).
  { providerProductId: "mock-chicken-breaded-400", name: "Філе куряче в паніровці, 400 г", category: "poultry-fillet", matches: [], packageSize: 400, packageUnit: "g", price: 79, inStock: true, nutritionPer100g: n(230, 15, 12, 16), composition: "філе куряче, борошно пшеничне, сухарі панірувальні (борошно пшеничне, сіль), яйце куряче, олія соняшникова" },
  { providerProductId: "mock-tuna-oil-160", name: "Тунець шматочками в олії, 160 г", category: "canned-fish", matches: [], packageSize: 160, packageUnit: "g", price: 89, inStock: true, nutritionPer100g: n(190, 24, 10.5, 0), composition: "тунець, олія соняшникова, сіль" },
  { providerProductId: "mock-sardine-240", name: "Сардина атлантична в олії, 240 г", category: "canned-fish", matches: [], packageSize: 240, packageUnit: "g", price: 75, inStock: true, nutritionPer100g: n(220, 19, 16, 0), composition: "сардина атлантична, олія соняшникова, сіль" },
  { providerProductId: "mock-buckwheat-green-500", name: "Гречка зелена, 500 г", category: "buckwheat", matches: [], packageSize: 500, packageUnit: "g", price: 49, inStock: true, nutritionPer100g: n(310, 13, 3, 62), composition: "гречка зелена непропарена" },
  { providerProductId: "mock-veg-mix-mexican-400", name: "Суміш мексиканська заморожена, 400 г", category: "frozen-vegetables", matches: [], packageSize: 400, packageUnit: "g", price: 58, inStock: true, nutritionPer100g: n(60, 3, 0.5, 11), composition: "кукурудза, горошок зелений, морква, перець солодкий, квасоля" },
  { providerProductId: "mock-pasta-penne-500", name: "Макарони пене, 500 г", category: "pasta", matches: [], packageSize: 500, packageUnit: "g", price: 44, inStock: true, nutritionPer100g: n(350, 12, 1.5, 71), composition: "борошно з твердих сортів пшениці, вода" },
  { providerProductId: "mock-oil-olive-500", name: "Олія оливкова, 500 мл", category: "oil", matches: ["оливкова олія"], packageSize: 500, packageUnit: "ml", price: 189, inStock: true, nutritionPer100g: n(898, 0, 99.8, 0), composition: "олія оливкова extra virgin" },
  { providerProductId: "mock-kefir-900", name: "Кефір 2,5%, 900 г", category: "kefir", matches: [], packageSize: 900, packageUnit: "g", price: 44, inStock: true, nutritionPer100g: n(53, 2.9, 2.5, 4), composition: "молоко нормалізоване, закваска кефірна" },
  { providerProductId: "mock-banana-1", name: "Банан, 1 шт", category: "fruit", matches: ["банан"], packageSize: 1, packageUnit: "pcs", price: 14, inStock: true, nutritionPer100g: n(89, 1.1, 0.3, 22.8), composition: "банан" },
];
