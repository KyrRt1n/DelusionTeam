import { Outlet } from "react-router-dom";

import AppFooter from "./AppFooter.js";
import AppHeader from "./AppHeader.js";

export default function AppLayout() {
  return (
    <div className="app-shell">
      <AppHeader />
      <Outlet />
      <AppFooter />
    </div>
  );
}
