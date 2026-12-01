import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { AppIcon } from "../ui/AppIcon.js";
import { authMethodsKey, DEMO_ACCOUNTS, demoLogin, getAuthMethods, type DemoAccountKey } from "../../features/auth/authClient.js";

/**
 * Sign-in actions as sibling elements (no wrapper), so the parent's styles for its links and buttons apply.
 * GitHub is shown unless the backend says it is not configured; demo accounts only when DEMO_LOGIN is on.
 */
export default function SignInButtons({ className = "auth-login-button", withIcon = false }: { className?: string; withIcon?: boolean }) {
  const methods = useQuery({ queryKey: authMethodsKey, queryFn: () => getAuthMethods(), retry: false, staleTime: Infinity });
  const [pending, setPending] = useState<DemoAccountKey | null>(null);
  const [failed, setFailed] = useState(false);

  const signIn = async (account: DemoAccountKey) => {
    setPending(account);
    setFailed(false);
    try {
      await demoLogin(account);
      // Same as returning from GitHub: reload, so every screen reads the new session.
      window.location.reload();
    } catch {
      setFailed(true);
      setPending(null);
    }
  };

  const showGithub = methods.data?.github !== false;
  return (
    <>
      {showGithub && <a className={className} href="/api/auth/github">{withIcon && <AppIcon name="user" size={17} />} Увійти через GitHub</a>}
      {methods.data?.demo && DEMO_ACCOUNTS.map((account) => (
        <button className={className} type="button" key={account.key} disabled={pending !== null} onClick={() => void signIn(account.key)}>
          {pending === account.key ? "Входимо…" : `Увійти як ${account.label.toLowerCase()}`}
        </button>
      ))}
      {failed && <span className="field-error" role="alert">Не вдалося увійти. Запустіть seed: npm run db:seed --workspace=backend</span>}
    </>
  );
}
