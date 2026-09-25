import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";
import { useFocusTrap } from "../ui/useFocusTrap.js";

export default function AppHeader() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const drawerRef = useFocusTrap<HTMLElement>(() => setMenuOpen(false), menuOpen);

  useEffect(() => setMenuOpen(false), [pathname]);

  const isPlanRoute = pathname.startsWith("/plan");
  const isPlansRoute = pathname.startsWith("/plans");
  const isSettingsRoute = pathname.startsWith("/settings");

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

        <nav className="desktop-nav" aria-label="Основна навігація">
          <Link className={`nav-link nav-button${isPlanRoute ? " nav-link-active" : ""}`} to={routes.store}>
            Створити план
          </Link>
          <Link className={`nav-link nav-button${isPlansRoute ? " nav-link-active" : ""}`} to={routes.plans}>
            Мої плани
          </Link>
          <Link className={`nav-link nav-button${isSettingsRoute ? " nav-link-active" : ""}`} to={routes.settings}>
            Налаштування
          </Link>
        </nav>

        <span className="catalog-badge">
          <span className="catalog-dot" aria-hidden="true" />
          Демо-каталог
        </span>
        <Link className="profile-button" to={routes.profile} aria-label="Відкрити особисті параметри">25</Link>
        <button className="mobile-menu-button" type="button" aria-label="Відкрити меню" aria-expanded={menuOpen} aria-controls="mobile-navigation" onClick={() => setMenuOpen(true)}>☰</button>
      </header>

      {menuOpen && (
        <div className="mobile-drawer-backdrop" role="presentation" onClick={() => setMenuOpen(false)}>
          <aside ref={drawerRef} className="mobile-drawer" id="mobile-navigation" role="dialog" aria-modal="true" aria-label="Мобільна навігація" tabIndex={-1} onClick={(event) => event.stopPropagation()}>
            <div className="drawer-profile">
              <span className="profile-button" aria-hidden="true">25</span>
              <span><strong>Demo-профіль</strong><small>Frontend-прототип</small></span>
              <button type="button" aria-label="Закрити меню" onClick={() => setMenuOpen(false)}>×</button>
            </div>
            <div className="drawer-catalog"><span className="catalog-dot" /> <span><strong>Статус каталогу</strong><small>Демо-каталог</small></span></div>
            <nav className="drawer-links" aria-label="Мобільне меню">
              <Link className={isPlanRoute ? "is-active" : ""} to={routes.store}><span>＋</span>Створити план</Link>
              <Link className={isPlansRoute ? "is-active" : ""} to={routes.plans}><span>▣</span>Мої плани</Link>
              <Link className={isSettingsRoute && pathname !== routes.profile ? "is-active" : ""} to={routes.settings}><span>⚙</span>Налаштування</Link>
              <Link className={pathname === routes.profile ? "is-active" : ""} to={routes.profile}><span>☷</span>Власні параметри</Link>
              <Link to={routes.cart}><span>▤</span>Demo-кошик</Link>
            </nav>
            <Link className="drawer-states-link" to={routes.systemStates}>Переглянути системні стани</Link>
          </aside>
        </div>
      )}
    </>
  );
}
