// Local mock catalog used when CATALOG_PROVIDER=mock. Product names, package sizes and prices
// are illustrative (modelled on a Ukrainian supermarket), not live store data.

import type { Branch, Unit } from "../../domain/ports/StoreCatalogPort.js";

export interface MockProduct {
  providerProductId: string;
  name: string;
  /** products of one category may substitute each other (findReplacements) */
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
}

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
];

export const MOCK_PRODUCTS: readonly MockProduct[] = [
  { providerProductId: "mock-chicken-fillet-500", name: "Філе куряче охолоджене, 500 г", category: "poultry", matches: ["куряче філе"], packageSize: 500, packageUnit: "g", price: 99.9, inStock: true },
  { providerProductId: "mock-chicken-fillet-1000", name: "Філе куряче охолоджене, 1 кг", category: "poultry", matches: ["куряче філе"], packageSize: 1, packageUnit: "kg", price: 189.9, inStock: true },
  { providerProductId: "mock-chicken-fillet-organic-500", name: "Філе куряче органічне, 500 г", category: "poultry", matches: ["куряче філе"], packageSize: 500, packageUnit: "g", price: 135, inStock: false },
  { providerProductId: "mock-turkey-fillet-450", name: "Філе індички охолоджене, 450 г", category: "poultry", matches: [], packageSize: 450, packageUnit: "g", price: 105, inStock: true },
  { providerProductId: "mock-chicken-thigh-450", name: "Стегно куряче без кістки, 450 г", category: "poultry", matches: ["курячі стегна"], packageSize: 450, packageUnit: "g", price: 89, inStock: true },
  { providerProductId: "mock-chicken-thigh-1000", name: "Стегна курячі охолоджені, 1 кг", category: "poultry", matches: ["курячі стегна"], packageSize: 1, packageUnit: "kg", price: 129, inStock: true },
  { providerProductId: "mock-buckwheat-400", name: "Крупа гречана, 400 г", category: "grain", matches: ["гречана крупа"], packageSize: 400, packageUnit: "g", price: 32, inStock: true },
  { providerProductId: "mock-buckwheat-800", name: "Крупа гречана, 800 г", category: "grain", matches: ["гречана крупа"], packageSize: 800, packageUnit: "g", price: 54.5, inStock: true },
  { providerProductId: "mock-rice-900", name: "Рис круглозерний, 900 г", category: "grain", matches: ["рис"], packageSize: 900, packageUnit: "g", price: 58, inStock: true },
  { providerProductId: "mock-pasta-400", name: "Макарони спагеті, 400 г", category: "pasta", matches: ["макарони"], packageSize: 400, packageUnit: "g", price: 36, inStock: true },
  { providerProductId: "mock-oats-500", name: "Пластівці вівсяні, 500 г", category: "cereal", matches: ["вівсяні пластівці"], packageSize: 500, packageUnit: "g", price: 45, inStock: true },
  { providerProductId: "mock-veg-mix-400", name: "Суміш овочева заморожена, 400 г", category: "vegetables", matches: ["овочева суміш"], packageSize: 400, packageUnit: "g", price: 62, inStock: true },
  { providerProductId: "mock-potato-1", name: "Картопля, 1 кг", category: "vegetables", matches: ["картопля"], packageSize: 1, packageUnit: "kg", price: 22, inStock: true },
  { providerProductId: "mock-potato-2", name: "Картопля, 2 кг", category: "vegetables", matches: ["картопля"], packageSize: 2, packageUnit: "kg", price: 40, inStock: true },
  { providerProductId: "mock-tomato-425", name: "Томати у власному соку, 425 г", category: "canned", matches: ["томати у власному соку"], packageSize: 425, packageUnit: "g", price: 58, inStock: true },
  { providerProductId: "mock-tuna-185", name: "Тунець консервований у власному соку, 185 г", category: "canned-fish", matches: ["тунець консервований"], packageSize: 185, packageUnit: "g", price: 99, inStock: true },
  { providerProductId: "mock-herbs-50", name: "Зелень (кріп, петрушка), 50 г", category: "greens", matches: ["зелень"], packageSize: 50, packageUnit: "g", price: 22, inStock: true, unavailableAtBranches: ["antonovycha"] },
  { providerProductId: "mock-oil-850", name: "Олія соняшникова рафінована, 850 мл", category: "oil", matches: ["соняшникова олія"], packageSize: 850, packageUnit: "ml", price: 69.9, inStock: true },
  { providerProductId: "mock-oil-1000", name: "Олія соняшникова рафінована, 1 л", category: "oil", matches: ["соняшникова олія"], packageSize: 1, packageUnit: "l", price: 79, inStock: true },
  { providerProductId: "mock-eggs-10", name: "Яйця курячі С1, 10 шт", category: "eggs", matches: ["яйця курячі"], packageSize: 10, packageUnit: "pcs", price: 72, inStock: true },
  { providerProductId: "mock-eggs-20", name: "Яйця курячі С1, 20 шт", category: "eggs", matches: ["яйця курячі"], packageSize: 20, packageUnit: "pcs", price: 138, inStock: true },
  { providerProductId: "mock-cottage-350", name: "Сир кисломолочний 5%, 350 г", category: "dairy", matches: ["сир кисломолочний"], packageSize: 350, packageUnit: "g", price: 79, inStock: true },
  { providerProductId: "mock-cottage-500", name: "Сир кисломолочний 5%, 500 г", category: "dairy", matches: ["сир кисломолочний"], packageSize: 500, packageUnit: "g", price: 108, inStock: true },
  { providerProductId: "mock-yogurt-270", name: "Йогурт натуральний 2%, 270 г", category: "dairy", matches: ["йогурт натуральний"], packageSize: 270, packageUnit: "g", price: 38, inStock: true },
  { providerProductId: "mock-milk-900", name: "Молоко 2,5%, 900 мл", category: "milk", matches: ["молоко"], packageSize: 900, packageUnit: "ml", price: 46, inStock: true },
  { providerProductId: "mock-banana-1", name: "Банан, 1 шт", category: "fruit", matches: ["банан"], packageSize: 1, packageUnit: "pcs", price: 14, inStock: true },
];
