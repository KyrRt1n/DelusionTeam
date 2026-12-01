import { Navigate, Route, Routes } from "react-router-dom";

import { planRoutes, routes } from "./app/routes.js";
import AppLayout from "./components/layout/AppLayout.js";
import ScrollToTop from "./components/layout/ScrollToTop.js";
import { MealPlanProvider } from "./features/mealPlan/MealPlanProvider.js";
import CatalogProviderSync from "./features/silpo/CatalogProviderSync.js";
import ProfilePrefillSync from "./features/mealPlan/ProfilePrefillSync.js";
import HomePage from "./pages/HomePage.js";
import PersonalProfilePage from "./pages/PersonalProfilePage.js";
import SavedPlansPage from "./pages/SavedPlansPage.js";
import SettingsPage from "./pages/SettingsPage.js";
import SystemStatesPage from "./pages/SystemStatesPage.js";
import CartReviewPage from "./pages/plan/CartReviewPage.js";
import ConditionsPage from "./pages/plan/ConditionsPage.js";
import DishDetailsPage from "./pages/plan/DishDetailsPage.js";
import PlanDishPage from "./pages/plan/PlanDishPage.js";
import PlanReplacementPage from "./pages/plan/PlanReplacementPage.js";
import PlanningPage from "./pages/plan/PlanningPage.js";
import PlanResultPage from "./pages/plan/PlanResultPage.js";
import ShoppingListPage from "./pages/plan/ShoppingListPage.js";
import RestrictionsPage from "./pages/plan/RestrictionsPage.js";
import ResultsPage from "./pages/plan/ResultsPage.js";
import ReviewPage from "./pages/plan/ReviewPage.js";
import StoreSelectionPage from "./pages/plan/StoreSelectionPage.js";
import SuccessPage from "./pages/plan/SuccessPage.js";
import SecondDishPage from "./pages/plan/SecondDishPage.js";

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
          <Route path={routes.results} element={<ResultsPage />} />
          <Route path={routes.dish} element={<DishDetailsPage />} />
          <Route path={routes.secondDish} element={<SecondDishPage />} />
          <Route path={routes.cart} element={<CartReviewPage />} />
          <Route path={routes.success} element={<SuccessPage />} />
          <Route path={routes.plans} element={<SavedPlansPage />} />
          <Route path={routes.settings} element={<SettingsPage />} />
          <Route path={routes.profile} element={<PersonalProfilePage />} />
          <Route path={routes.systemStates} element={<SystemStatesPage />} />
          <Route path="*" element={<Navigate replace to={routes.home} />} />
        </Route>
      </Routes>
    </MealPlanProvider>
  );
}
