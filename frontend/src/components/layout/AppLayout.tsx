import { Outlet } from "react-router-dom";

import { useMotionFeedback } from "../ui/useMotionFeedback.js";
import AppFooter from "./AppFooter.js";
import AppHeader from "./AppHeader.js";

export default function AppLayout() {
  const { rootRef, onClickCapture } = useMotionFeedback();
  return (
    <div ref={rootRef} className="app-shell" onClickCapture={onClickCapture}>
      <AppHeader />
      <Outlet />
      <AppFooter />
    </div>
  );
}
