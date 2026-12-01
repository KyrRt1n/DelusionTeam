import { Route, Routes } from "react-router-dom";

import { planRoutes, routes } from "./app/routes.js";
import AppLayout from "./components/layout/AppLayout.js";
import ScrollToTop from "./components/layout/ScrollToTop.js";
import { MealPlanProvider } from "./features/mealPlan/MealPlanProvider.js";
import CatalogProviderSync from "./features/silpo/CatalogProviderSync.js";
import ProfilePrefillSync from "./features/mealPlan/ProfilePrefillSync.js";
import HomePage from "./pages/HomePage.js";
import PersonalProfilePage from "./pages/PersonalProfilePage.js";
import NotFoundPage from "./pages/NotFoundPage.js";
import SavedPlansPage from "./pages/SavedPlansPage.js";
import SettingsPage from "./pages/SettingsPage.js";
import ConditionsPage from "./pages/plan/ConditionsPage.js";
import PlanDishPage from "./pages/plan/PlanDishPage.js";
import PlanReplacementPage from "./pages/plan/PlanReplacementPage.js";
import PlanningPage from "./pages/plan/PlanningPage.js";
import PlanResultPage from "./pages/plan/PlanResultPage.js";
import ShoppingListPage from "./pages/plan/ShoppingListPage.js";
import RestrictionsPage from "./pages/plan/RestrictionsPage.js";
import ReviewPage from "./pages/plan/ReviewPage.js";
import StoreSelectionPage from "./pages/plan/StoreSelectionPage.js";

export default function App() {
  return (
    <MealPlanProvider>
      <CatalogProviderSync />
      <ProfilePrefillSync />
      <ScrollToTop />
      <Routes>
        <Route element={<AppLayout />}>
          <Route path={routes.home} element={<HomePage />} />
          <Route path={routes.store} element={<StoreSelectionPage />} />
          <Route path={routes.conditions} element={<ConditionsPage />} />
          <Route path={routes.restrictions} element={<RestrictionsPage />} />
          <Route path={routes.review} element={<ReviewPage />} />
          <Route path={routes.planning} element={<PlanningPage />} />
          <Route path={planRoutes.resultPattern} element={<PlanResultPage />} />
          <Route path={planRoutes.dishPattern} element={<PlanDishPage />} />
          <Route path={planRoutes.shoppingListPattern} element={<ShoppingListPage />} />
          <Route path={planRoutes.replacementPattern} element={<PlanReplacementPage />} />
          <Route path={routes.plans} element={<SavedPlansPage />} />
          <Route path={routes.settings} element={<SettingsPage />} />
          <Route path={routes.profile} element={<PersonalProfilePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </MealPlanProvider>
  );
}
