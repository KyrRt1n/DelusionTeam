// Deterministic recipe templates for the first working scenario (no LLM involved).
// Amounts are per ONE serving; the planner scales them by the profile's `servings`.
// Dairy is tagged "lactose" because that is the value the profile API stores today
// (the docs taxonomy says "milk": known drift G-1 in docs/requirements-digest.md).

import type { RecipeTemplate } from "./types.js";

export const RECIPES: readonly RecipeTemplate[] = [
  {
    id: "chicken-buckwheat",
    title: "Куряче філе з гречкою та овочами",
    mealSlot: "dinner",
    requiredAppliances: ["stove"],
    minutes: 25,
    ingredients: [
      { canonicalName: "куряче філе", amountPerServing: 200, unit: "g" },
      { canonicalName: "гречана крупа", amountPerServing: 100, unit: "g" },
      { canonicalName: "овочева суміш", amountPerServing: 150, unit: "g" },
      { canonicalName: "соняшникова олія", amountPerServing: 10, unit: "ml" },
    ],
    steps: [
      "Промийте гречку, залийте водою та варіть під кришкою приблизно 15 хвилин.",
      "Наріжте філе та обсмажте на олії до готовності.",
      "Додайте овочеву суміш і прогрійте кілька хвилин.",
      "Подайте гречку з філе та овочами.",
    ],
    containsAllergens: [],
  },
  {
    id: "tuna-omelette",
    title: "Омлет з тунцем та зеленню",
    mealSlot: "breakfast",
    requiredAppliances: ["stove"],
    minutes: 20,
    ingredients: [
      { canonicalName: "яйця курячі", amountPerServing: 3, unit: "pcs" },
      { canonicalName: "тунець консервований", amountPerServing: 60, unit: "g" },
      { canonicalName: "зелень", amountPerServing: 10, unit: "g", optional: true },
      { canonicalName: "соняшникова олія", amountPerServing: 5, unit: "ml" },
    ],
    steps: [
      "Збийте яйця виделкою до однорідності.",
      "Розімніть тунець і змішайте з яйцями.",
      "Вилийте суміш на розігріту пательню з олією та смажте під кришкою.",
      "Посипте подрібненою зеленню й подайте.",
    ],
    containsAllergens: ["eggs", "seafood"],
  },
  {
    id: "cottage-cheese-bake",
    title: "Сирна запіканка в мікрохвильовці",
    mealSlot: "breakfast",
    requiredAppliances: ["microwave"],
    minutes: 10,
    ingredients: [
      { canonicalName: "сир кисломолочний", amountPerServing: 150, unit: "g" },
      { canonicalName: "яйця курячі", amountPerServing: 1, unit: "pcs" },
      { canonicalName: "йогурт натуральний", amountPerServing: 70, unit: "g", optional: true },
    ],
    steps: [
      "Змішайте сир з яйцем до однорідної маси.",
      "Розкладіть у форму для мікрохвильовки.",
      "Випікайте на максимальній потужності 4–5 хвилин.",
      "Подайте з йогуртом.",
    ],
    containsAllergens: ["lactose", "eggs"],
  },
  {
    id: "oatmeal-banana",
    title: "Вівсянка з бананом на молоці",
    mealSlot: "breakfast",
    requiredAppliances: ["stove"],
    minutes: 10,
    ingredients: [
      { canonicalName: "вівсяні пластівці", amountPerServing: 60, unit: "g" },
      { canonicalName: "молоко", amountPerServing: 200, unit: "ml" },
      { canonicalName: "банан", amountPerServing: 1, unit: "pcs" },
    ],
    steps: [
      "Закип'ятіть молоко в ковшику.",
      "Додайте пластівці та варіть 5 хвилин, помішуючи.",
      "Наріжте банан кружальцями та додайте до каші.",
    ],
    containsAllergens: ["lactose", "gluten"],
  },
  {
    id: "pasta-tomato",
    title: "Паста з томатним соусом",
    mealSlot: "dinner",
    requiredAppliances: ["stove"],
    minutes: 20,
    ingredients: [
      { canonicalName: "макарони", amountPerServing: 100, unit: "g" },
      { canonicalName: "томати у власному соку", amountPerServing: 120, unit: "g" },
      { canonicalName: "соняшникова олія", amountPerServing: 10, unit: "ml" },
    ],
    steps: [
      "Відваріть макарони в підсоленій воді до стану al dente.",
      "Розімніть томати й тушкуйте на олії 8–10 хвилин.",
      "З'єднайте пасту із соусом і подайте гарячою.",
    ],
    containsAllergens: ["gluten"],
  },
  {
    id: "oven-chicken-potatoes",
    title: "Куряче стегно з картоплею в духовці",
    mealSlot: "dinner",
    requiredAppliances: ["oven"],
    minutes: 45,
    ingredients: [
      { canonicalName: "курячі стегна", amountPerServing: 250, unit: "g" },
      { canonicalName: "картопля", amountPerServing: 250, unit: "g" },
      { canonicalName: "соняшникова олія", amountPerServing: 10, unit: "ml" },
    ],
    steps: [
      "Розігрійте духовку до 200 °C.",
      "Наріжте картоплю часточками та змішайте з олією й спеціями.",
      "Викладіть стегна й картоплю на деко та запікайте 35–40 хвилин.",
    ],
    containsAllergens: [],
  },
  {
    id: "rice-vegetables-microwave",
    title: "Рис з овочами в мікрохвильовці",
    mealSlot: "lunch",
    requiredAppliances: ["microwave"],
    minutes: 20,
    ingredients: [
      { canonicalName: "рис", amountPerServing: 80, unit: "g" },
      { canonicalName: "овочева суміш", amountPerServing: 150, unit: "g" },
      { canonicalName: "соняшникова олія", amountPerServing: 5, unit: "ml" },
    ],
    steps: [
      "Промийте рис і залийте подвійним об'ємом води в мисці для мікрохвильовки.",
      "Готуйте 12–14 хвилин, накривши кришкою.",
      "Додайте овочеву суміш та олію й прогрійте ще 4 хвилини.",
    ],
    containsAllergens: [],
  },
];
