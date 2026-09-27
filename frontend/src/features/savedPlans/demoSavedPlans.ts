import { routes } from "../../app/routes.js";

export type SavedPlan = {
  id: "chicken-buckwheat" | "tuna-omelette";
  title: string;
  date: string;
  servings: number;
  minutes: number;
  price: string;
  description: string;
  route: string;
  tags: Array<"quick" | "protein">;
};

export const savedPlans: SavedPlan[] = [
  {
    id: "chicken-buckwheat",
    title: "Куряче філе з гречкою та овочами",
    date: "22 вересня 2026",
    servings: 2,
    minutes: 25,
    price: "201,90 грн",
    description: "Збалансований раціон із високим вмістом чистого білка та овочів.",
    route: routes.savedPlan,
    tags: ["quick", "protein"],
  },
  {
    id: "tuna-omelette",
    title: "Омлет з тунцем та зеленню",
    date: "20 вересня 2026",
    servings: 2,
    minutes: 20,
    price: "198,70 грн",
    description: "Легкий поживний варіант із яйцями, тунцем, зеленню та томатами.",
    route: routes.secondDish,
    tags: ["quick", "protein"],
  },
];
