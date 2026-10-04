import { useEffect } from "react";
import { Outlet } from "react-router-dom";

import { useMotionFeedback } from "../ui/useMotionFeedback.js";
import ChromaticRefraction from "../ui/ChromaticRefraction.js";
import { attachAnchoredGlassDrag } from "../ui/anchoredGlassDrag.js";
import { SuccessToastProvider } from "../ui/SuccessToastProvider.js";
import AppFooter from "./AppFooter.js";
import AppHeader from "./AppHeader.js";

export default function AppLayout() {
  const { rootRef, onClickCapture } = useMotionFeedback();
  useEffect(() => attachAnchoredGlassDrag(document), []);
  return (
    <div ref={rootRef} className="app-shell" onClickCapture={onClickCapture}>
      <svg className="glass-defs" width="0" height="0" aria-hidden="true" focusable="false">
        <defs><filter data-pull-prism-template="" x="0" y="0" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feImage x="0" y="0" preserveAspectRatio="none" result="rim" />
          <ChromaticRefraction />
        </filter></defs>
      </svg>
      <SuccessToastProvider>
        <AppHeader />
        <Outlet />
        <AppFooter />
      </SuccessToastProvider>
    </div>
  );
}
