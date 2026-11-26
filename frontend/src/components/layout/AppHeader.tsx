import { AppIcon } from "../ui/AppIcon.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { consumePlanningSignIn, currentUserKey, getCurrentUser, logout, rememberPlanningSignIn, type AuthUser } from "../../features/auth/authClient.js";
import { preferencesKey } from "../../features/preferences/usePreferences.js";
import { ChevronDownIcon } from "../ui/ChevronDownIcon.js";
import { ProfileAvatar } from "../ui/ProfileAvatar.js";
import MotionChoices from "../ui/MotionChoices.js";
import { useAnimatedPresence } from "../ui/useAnimatedPresence.js";
import { useFocusTrap } from "../ui/useFocusTrap.js";
import { catalogBadge, SILPO_CARD_ID } from "../../features/silpo/catalogStatus.js";
import { useSilpoConnection } from "../../features/silpo/useSilpoConnection.js";

type AuthState =
  | { status: "loading" }
  | { status: "anonymous" }
  | { status: "authenticated"; user: AuthUser }
  | { status: "error"; retryFailed: boolean };

export default function AppHeader() {
  const queryClient = useQueryClient();
  const currentUser = useQuery({ queryKey: currentUserKey, queryFn: () => getCurrentUser(), enabled: false });
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [authState, setAuthState] = useState<AuthState>({ status: "loading" });
  const [logoutPending, setLogoutPending] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const activeRef = useRef(true);
  const drawer = useAnimatedPresence<HTMLElement>(menuOpen, "drawer");
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const profileTriggerRef = useRef<HTMLButtonElement>(null);
  const profileMenu = useAnimatedPresence<HTMLDivElement>(profileOpen, "popover", profileTriggerRef);
  const drawerRef = useFocusTrap<HTMLElement>(() => setMenuOpen(false), drawer.present, drawer.panelRef);

  useEffect(() => { setMenuOpen(false); setProfileOpen(false); }, [pathname]);
  useEffect(() => {
    if (!profileOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !profileMenuRef.current?.contains(event.target)) setProfileOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setProfileOpen(false); profileTriggerRef.current?.focus(); }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("pointerdown", onPointerDown); document.removeEventListener("keydown", onKeyDown); };
  }, [profileOpen]);
  const checkAuth = useCallback((isRetry = false) => {
    setAuthState({ status: "loading" });
    void getCurrentUser()
      .then((user) => {
        if (activeRef.current) {
          queryClient.setQueryData(currentUserKey, user);
          setAuthState(user ? { status: "authenticated", user } : { status: "anonymous" });
        }
      })
      .catch(() => {
        if (activeRef.current) setAuthState({ status: "error", retryFailed: isRetry });
      });
  }, [queryClient]);
  useEffect(() => {
    activeRef.current = true;
    checkAuth();
    return () => { activeRef.current = false; };
  }, [checkAuth]);
  useEffect(() => {
    if (authState.status === "authenticated" && consumePlanningSignIn() && pathname === routes.home) {
      navigate(routes.store, { replace: true });
    }
  }, [authState.status, navigate, pathname]);

  const signOut = async () => {
    setLogoutPending(true);
    setLogoutError("");
    try {
      await logout();
      queryClient.setQueryData(preferencesKey, { status: "unauthorized" });
      queryClient.setQueryData(currentUserKey, null);
      setAuthState({ status: "anonymous" });
      setMenuOpen(false);
      setProfileOpen(false);
    } catch {
      setLogoutError("Не вдалося вийти. Спробуйте ще раз.");
    } finally {
      setLogoutPending(false);
    }
  };

  const isPlanRoute = pathname.startsWith("/plan/");
  const isPlansRoute = pathname.startsWith("/plans");
  const isSettingsRoute = pathname.startsWith("/settings");
  const silpo = useSilpoConnection(authState.status === "authenticated");
  const badge = catalogBadge(authState.status === "authenticated" ? silpo.data : undefined, silpo.wasConnected);
  const showCatalogStatus = authState.status === "authenticated";
  const catalogTarget = showCatalogStatus ? `${routes.settings}#${SILPO_CARD_ID}` : routes.results;
  const catalogTitle = showCatalogStatus ? badge.title : "Переглянути приклад без входу";
  const rememberStore = pathname === routes.store ? rememberPlanningSignIn : undefined;
  const avatarId = authState.status === "authenticated"
    ? (currentUser.data?.id === authState.user.id ? currentUser.data.avatarId : authState.user.avatarId) ?? "avocado"
    : "avocado";

  return (
    <>
      <header className="site-header">
        <button
          className="brand brand-button"
          type="button"
          onClick={() => navigate(routes.home)}
          aria-label="Cooksi — на головну"
        >
          <svg className="brand-mark" viewBox="0 0 48 48" aria-hidden="true">
            <path d="M14 11.5c7.8 0 15 4.3 18.8 11.2C26.2 24 20.6 28 18.2 34.2c-5.4-3.4-8.5-9.7-8-16.1.2-2.4 1.5-6.6 3.8-6.6Z" />
            <path d="M20 36.5c2.4-8 8.2-14.3 16-17.3" />
          </svg>
          <span>Cooksi</span>
        </button>

        <MotionChoices as="nav" className="desktop-nav" aria-label="Основна навігація" value={pathname} underline>
          <Link className={`nav-link nav-button${isPlanRoute ? " nav-link-active" : ""}`} aria-current={isPlanRoute ? "page" : undefined} to={routes.store}>
            <AppIcon name="create-plan" /> Створити план
          </Link>
          <Link className={`nav-link nav-button${isPlansRoute ? " nav-link-active" : ""}`} aria-current={isPlansRoute ? "page" : undefined} to={routes.plans}>
            <AppIcon name="plans" /> Мої плани
          </Link>
          <Link className={`nav-link nav-button${isSettingsRoute ? " nav-link-active" : ""}`} aria-current={isSettingsRoute ? "page" : undefined} to={routes.settings}>
            <AppIcon name="settings" /> Налаштування
          </Link>
        </MotionChoices>

        <Link className={`catalog-badge${badge.connected ? " is-connected" : ""}${badge.lost ? " is-lost" : ""}`} to={catalogTarget} title={catalogTitle}>
          <AppIcon name="catalog" size={16} />
          {showCatalogStatus ? badge.label : "Демо"}
        </Link>
        {authState.status === "loading" && <span className="auth-loading" aria-label="Перевіряємо авторизацію">•••</span>}
        {authState.status === "anonymous" && (
          <a className="auth-login-button" href="/api/auth/github" onClick={rememberStore}><AppIcon name="user" size={17} /> Увійти через GitHub</a>
        )}
        {authState.status === "error" && (
          <div className="auth-retry"><span className="auth-error" role="status">{authState.retryFailed ? "Повторна перевірка не вдалася" : "Не вдалося перевірити вхід"}</span><button className="auth-login-button" type="button" onClick={() => checkAuth(true)}><AppIcon name="refresh" size={17} /> Повторити</button></div>
        )}
        {authState.status === "authenticated" && (
          <div ref={profileMenuRef} className="auth-menu" data-open={profileOpen || undefined}>
            <button ref={profileTriggerRef} className="auth-menu-trigger" type="button" aria-label={`Меню користувача ${authState.user.displayName}`} aria-expanded={profileOpen} aria-controls="profile-menu" onClick={() => setProfileOpen((current) => !current)}>
              <ProfileAvatar id={avatarId} />
              <span className="auth-user-name">{authState.user.displayName}</span>
              <ChevronDownIcon />
            </button>
            {profileMenu.present && <div ref={profileMenu.panelRef} className="auth-menu-popover" id="profile-menu" data-closing={profileMenu.closing || undefined} aria-hidden={!profileOpen}>
              <Link tabIndex={profileOpen ? 0 : -1} to={routes.profile}><AppIcon name="user" /> Особисті параметри</Link>
              <button type="button" tabIndex={profileOpen ? 0 : -1} disabled={logoutPending} onClick={() => void signOut()}><AppIcon name="logout" /> {logoutPending ? "Виходимо…" : "Вийти"}</button>
              {logoutError && <small role="alert">{logoutError}</small>}
            </div>}
          </div>
        )}
        <button className="mobile-menu-button" type="button" aria-label="Відкрити меню" aria-expanded={menuOpen} aria-controls="mobile-navigation" onClick={() => setMenuOpen(true)}><AppIcon name="menu" /></button>
      </header>

      {drawer.present && (
        <div ref={drawer.backdropRef} className="mobile-drawer-backdrop" data-closing={drawer.closing || undefined} role="presentation" onClick={() => setMenuOpen(false)}>
          <aside ref={drawerRef} className="mobile-drawer" id="mobile-navigation" role="dialog" aria-modal="true" aria-label="Мобільна навігація" tabIndex={-1} onClick={(event) => event.stopPropagation()}>
            <div className="drawer-profile">
              {authState.status === "authenticated" ? <ProfileAvatar id={avatarId} /> : <span className="profile-button" aria-hidden="true"><AppIcon name="user" /></span>}
              <span>
                <strong>{authState.status === "authenticated" ? authState.user.displayName : "Гість"}</strong>
                <small>{authState.status === "loading" ? "Перевіряємо вхід…" : authState.status === "authenticated" ? "GitHub-профіль" : authState.status === "error" ? authState.retryFailed ? "Повторна перевірка не вдалася" : "Перевірте backend і базу даних" : "Вхід не виконано"}</small>
              </span>
              <button type="button" aria-label="Закрити меню" onClick={() => setMenuOpen(false)}><AppIcon name="close" /></button>
            </div>
            <div className="drawer-auth-actions">
              {authState.status === "authenticated"
                ? <button type="button" disabled={logoutPending} onClick={() => void signOut()}><AppIcon name="logout" /> {logoutPending ? "Виходимо…" : "Вийти"}</button>
                : authState.status === "anonymous"
                  ? <a href="/api/auth/github" onClick={rememberStore}><AppIcon name="user" size={17} /> Увійти через GitHub</a>
                  : authState.status === "error" && <button type="button" onClick={() => checkAuth(true)}><AppIcon name="refresh" size={17} /> Повторити перевірку входу</button>}
              {logoutError && <small role="alert">{logoutError}</small>}
            </div>
            <Link className="drawer-catalog" to={catalogTarget} title={catalogTitle}>
              <AppIcon name="catalog" />
              <span>{showCatalogStatus ? <><strong>Статус каталогу</strong><small>{badge.label}</small></> : <strong>Переглянути приклад</strong>}</span>
            </Link>
            <nav className="drawer-links" aria-label="Мобільне меню">
              <Link className={isPlanRoute ? "is-active" : ""} to={routes.store}><AppIcon name="create-plan" />Створити план</Link>
              <Link className={isPlansRoute ? "is-active" : ""} to={routes.plans}><AppIcon name="plans" />Мої плани</Link>
              <Link className={isSettingsRoute && pathname !== routes.profile ? "is-active" : ""} to={routes.settings}><AppIcon name="settings" />Налаштування</Link>
              <Link className={pathname === routes.profile ? "is-active" : ""} to={routes.profile}><AppIcon name="user" />Власні параметри</Link>
            </nav>
            <Link className="drawer-states-link" to={routes.systemStates}><AppIcon name="info" size={16} /> Переглянути системні стани</Link>
          </aside>
        </div>
      )}
    </>
  );
}
