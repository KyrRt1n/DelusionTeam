import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { routes } from "../../app/routes.js";

export default function AppHeader() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [notice, setNotice] = useState("");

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
          <Link className={`nav-link nav-button${pathname.startsWith("/plan") ? " nav-link-active" : ""}`} to={routes.store}>
            Створити план
          </Link>
          <button className="nav-link nav-button" type="button" onClick={() => setNotice("Збережені плани з’являться після першого підбору.")}>
            Мої плани
          </button>
          <button className="nav-link nav-button" type="button" onClick={() => setNotice("Налаштування профілю додамо після отримання макетів.")}>
            Налаштування
          </button>
        </nav>

        <span className="catalog-badge">
          <span className="catalog-dot" aria-hidden="true" />
          Демо-каталог
        </span>
      </header>
      {notice && <p className="action-notice header-notice" aria-live="polite">{notice}</p>}
    </>
  );
}
