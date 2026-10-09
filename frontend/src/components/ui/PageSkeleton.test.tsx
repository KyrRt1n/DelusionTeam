import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { describe, expect, it } from "vitest";

import { currentUserKey } from "../../features/auth/authClient.js";
import { initialProfile, type PreferencesResult } from "../../features/preferences/preferencesClient.js";
import { preferencesKey } from "../../features/preferences/usePreferences.js";
import PersonalProfilePage from "../../pages/PersonalProfilePage.js";
import SettingsPage from "../../pages/SettingsPage.js";
import { ProfileIdentitySkeleton } from "./PageSkeleton.js";
import { SuccessToastProvider } from "./SuccessToastProvider.js";

const loadedPreferences: PreferencesResult = { status: "ready", profile: {
  ...initialProfile, userId: "11111111-1111-4111-8111-111111111111", updatedAt: "2026-10-05T12:00:00Z",
} };

function renderPage(variant: "settings" | "profile", state: "pending" | "ready" | "missing" | "refreshing" | "unauthorized" | "error") {
  // Preserve the cached failure instead of retrying it on this server-rendered mount.
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
  client.setQueryData(currentUserKey, { id: "11111111-1111-4111-8111-111111111111", displayName: "Cooksi Tester", avatarId: "lemon" });
  if (state === "ready" || state === "refreshing") client.setQueryData(preferencesKey, loadedPreferences);
  if (state === "missing" || state === "unauthorized") client.setQueryData(preferencesKey, { status: state });
  if (state === "refreshing") client.getQueryCache().find({ queryKey: preferencesKey })!.setState({ fetchStatus: "fetching" });
  if (state === "error") client.getQueryCache().build(client, { queryKey: preferencesKey }).setState({ status: "error", error: new Error("Unavailable"), fetchStatus: "idle" });
  return renderToStaticMarkup(<QueryClientProvider client={client}><StaticRouter location={variant === "profile" ? "/profile" : "/settings"}><SuccessToastProvider>{variant === "profile" ? <PersonalProfilePage /> : <SettingsPage />}</SuccessToastProvider></StaticRouter></QueryClientProvider>);
}

describe.each(["settings", "profile"] as const)("%s page loading", (variant) => {
  it("shows its full skeleton with one loading announcement and no editable controls while data is pending", () => {
    const html = renderPage(variant, "pending");
    expect(html).toContain("page-skeleton");
    expect(html).toContain('aria-busy="true"');
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html).toContain(variant === "profile" ? 'class="profile-layout" aria-hidden="true"' : 'class="settings-layout" aria-hidden="true"');
    expect(html).not.toMatch(/<(?:input|button)\b/);
  });

  it.each(["ready", "missing", "refreshing"] as const)("keeps actual content instead of a skeleton for %s data", (state) => {
    const html = renderPage(variant, state);
    expect(html).not.toContain("page-skeleton");
    expect(html).toContain("<input");
    expect(html).toContain(variant === "profile" ? "Вік, років" : "Бюджет на день, грн");
  });

  it("replaces loading with the sign-in prompt for unauthorized access", () => {
    const html = renderPage(variant, "unauthorized");
    expect(html).not.toContain("page-skeleton");
    expect(html).toContain("Спочатку увійдіть через GitHub");
    expect(html).not.toContain("<input");
  });

  it("replaces loading with a retry action after a load error", () => {
    const html = renderPage(variant, "error");
    expect(html).not.toContain("page-skeleton");
    expect(html).toContain('role="alert"');
    expect(html).toContain("Спробувати ще раз");
  });
});

it("keeps the avatar collection out of general settings", () => {
  const html = renderPage("settings", "ready");
  expect(html).not.toContain("account-profile-card");
  expect(html).not.toContain("avatar-grid");
  expect(html).not.toContain("Випадкова іконка");
});

it("announces the compact identity loading state without exposing placeholders", () => {
  const html = renderToStaticMarkup(<ProfileIdentitySkeleton />);
  expect(html).toContain('aria-busy="true"');
  expect(html.match(/role="status"/g)).toHaveLength(1);
  expect(html).toContain('class="skeleton-identity" aria-hidden="true"');
  expect(html).not.toMatch(/<(?:input|button)\b/);
});
