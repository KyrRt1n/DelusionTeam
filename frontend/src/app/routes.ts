export const routes = {
  home: "/",
  store: "/plan/store",
  conditions: "/plan/conditions",
  restrictions: "/plan/restrictions",
  review: "/plan/review",
  planning: "/plan/creating",
  plans: "/plans",
  settings: "/settings",
  profile: "/settings/profile",
} as const;

// Routes of the real (backend-backed) plan; the plan id in the URL lets a saved plan reopen after a restart.
export const planRoutes = {
  resultPattern: "/plan/result/:planId",
  dishPattern: "/plan/result/:planId/dishes/:dishId",
  shoppingListPattern: "/plan/result/:planId/shopping-list",
  replacementPattern: "/plan/result/:planId/products/:ingredientId/replacement",
  result: (planId: string) => `/plan/result/${encodeURIComponent(planId)}`,
  dish: (planId: string, dishId: string) => `/plan/result/${encodeURIComponent(planId)}/dishes/${encodeURIComponent(dishId)}`,
  shoppingList: (planId: string) => `/plan/result/${encodeURIComponent(planId)}/shopping-list`,
  replacement: (planId: string, ingredientId: string) =>
    `/plan/result/${encodeURIComponent(planId)}/products/${encodeURIComponent(ingredientId)}/replacement`,
} as const;
