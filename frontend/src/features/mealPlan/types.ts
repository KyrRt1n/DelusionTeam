export type StoreId = "vasylkivska" | "antonovycha";

export type Goal = "Підтримання" | "Схуднення" | "Набір маси";

export type Priority = "Збалансовано" | "Більше білка" | "Економія";

export type MealPlanForm = {
  storeId: StoreId;
  appliances: string[];
  budget: number;
  servings: number;
  maxMinutes: number;
  goal: Goal;
  priority: Priority;
  peanutExcluded: boolean;
  exclusions: string;
  wish: string;
};

export type Alternative = {
  id: "turkey" | "thigh" | "organic";
  name: string;
  pack: string;
  price: number;
  protein: string;
  note: string;
};

export type DemoProductIcon = "poultry" | "grain" | "vegetables" | "oil" | "egg" | "fish" | "greens" | "tomato" | "spices";

export type DemoProduct = {
  icon: DemoProductIcon;
  name: string;
  meta: string;
  price: number;
};
