import { flushSync } from "react-dom";
import { useNavigate } from "react-router-dom";

import { ButtonLink, type ButtonLinkProps } from "./Button.js";
import { prefersReducedMotion } from "./motion.js";
import { shouldTransitionPhoto, transitionPhotoNavigation, type PhotoTransitionDocument } from "./photoTransition.js";

export default function DishLink({ to, onClick, target, reloadDocument = false, replace = false, state, relative = "route", preventScrollReset = false, ...props }: ButtonLinkProps) {
  const navigate = useNavigate();
  return <ButtonLink {...props} to={to} target={target} reloadDocument={reloadDocument} replace={replace} state={state} relative={relative} preventScrollReset={preventScrollReset} onClick={(event) => {
    onClick?.(event);
    const doc: PhotoTransitionDocument = document;
    if (reloadDocument || !shouldTransitionPhoto(event, target, event.currentTarget.hasAttribute("download"), prefersReducedMotion(), typeof doc.startViewTransition === "function")) return;
    event.preventDefault();
    transitionPhotoNavigation(doc, () => {
      flushSync(() => navigate(to, { replace, state, relative, preventScrollReset }));
      document.querySelector("main")?.classList.add("photo-arrived");
      if (!preventScrollReset) window.scrollTo({ top: 0, behavior: "auto" });
    });
  }} />;
}
