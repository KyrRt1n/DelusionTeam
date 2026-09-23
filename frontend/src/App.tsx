import { Navigate, Route, Routes } from "react-router-dom";

import { routes } from "./app/routes.js";
import AppLayout from "./components/layout/AppLayout.js";
import ScrollToTop from "./components/layout/ScrollToTop.js";
import { MealPlanProvider } from "./features/mealPlan/MealPlanProvider.js";
import HomePage from "./pages/HomePage.js";
import CartReviewPage from "./pages/plan/CartReviewPage.js";
import ConditionsPage from "./pages/plan/ConditionsPage.js";
import DishDetailsPage from "./pages/plan/DishDetailsPage.js";
import PlanningPage from "./pages/plan/PlanningPage.js";
import ProductReplacementPage from "./pages/plan/ProductReplacementPage.js";
import RestrictionsPage from "./pages/plan/RestrictionsPage.js";
import ResultsPage from "./pages/plan/ResultsPage.js";
import ReviewPage from "./pages/plan/ReviewPage.js";
import StoreSelectionPage from "./pages/plan/StoreSelectionPage.js";
import SuccessPage from "./pages/plan/SuccessPage.js";

export default function App() {
  return (
    <MealPlanProvider>
      <ScrollToTop />
      <Routes>
        <Route element={<AppLayout />}>
          <Route path={routes.home} element={<HomePage />} />
          <Route path={routes.store} element={<StoreSelectionPage />} />
          <Route path={routes.conditions} element={<ConditionsPage />} />
          <Route path={routes.restrictions} element={<RestrictionsPage />} />
          <Route path={routes.review} element={<ReviewPage />} />
          <Route path={routes.planning} element={<PlanningPage />} />
          <Route path={routes.results} element={<ResultsPage />} />
          <Route path={routes.dish} element={<DishDetailsPage />} />
          <Route path={routes.replacement} element={<ProductReplacementPage />} />
          <Route path={routes.cart} element={<CartReviewPage />} />
          <Route path={routes.success} element={<SuccessPage />} />
          <Route path="*" element={<Navigate replace to={routes.home} />} />
        </Route>
      </Routes>
    </MealPlanProvider>
  );
}
