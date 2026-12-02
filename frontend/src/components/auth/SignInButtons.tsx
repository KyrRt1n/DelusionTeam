import { useQuery } from "@tanstack/react-query";

import { AppIcon } from "../ui/AppIcon.js";
import { authMethodsKey, getAuthMethods } from "../../features/auth/authClient.js";

/**
 * Sign-in action as a sibling element (no wrapper), so the parent's styles for its links apply.
 * Cooksi signs in only through GitHub; it is hidden when the backend says GitHub is not configured.
 * Demo settings are applied from «Особисті параметри» instead of separate demo accounts.
 */
export default function SignInButtons({ className = "auth-login-button", withIcon = false }: { className?: string; withIcon?: boolean }) {
  const methods = useQuery({ queryKey: authMethodsKey, queryFn: () => getAuthMethods(), retry: false, staleTime: Infinity });
  if (methods.data?.github === false) return null;
  return <a className={className} href="/api/auth/github">{withIcon && <AppIcon name="user" size={17} />} Увійти через GitHub</a>;
}
