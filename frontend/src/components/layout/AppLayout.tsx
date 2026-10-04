import { useEffect } from "react";
import { Outlet } from "react-router-dom";

import { useMotionFeedback } from "../ui/useMotionFeedback.js";
import { attachAnchoredGlassDrag } from "../ui/anchoredGlassDrag.js";
import { SuccessToastProvider } from "../ui/SuccessToastProvider.js";
import AppFooter from "./AppFooter.js";
import AppHeader from "./AppHeader.js";

export default function AppLayout() {
  const { rootRef, onClickCapture } = useMotionFeedback();
  useEffect(() => attachAnchoredGlassDrag(document), []);
  return (
    <div ref={rootRef} className="app-shell" onClickCapture={onClickCapture}>
      <SuccessToastProvider>
        <AppHeader />
        <Outlet />
        <AppFooter />
      </SuccessToastProvider>
    </div>
  );
}
