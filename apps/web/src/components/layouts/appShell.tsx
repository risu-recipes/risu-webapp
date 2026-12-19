import type { FC } from "react";
import { RouterProvider } from "@heroui/react";
import { Suspense, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, Outlet, useHref, useLocation, useMatch, useNavigate } from "react-router";
import { useAuth } from "../../contexts/authContext";
import { useAppliedPreferences } from "../../hooks/useAppliedPreferences";
import { usePageArrival } from "../../hooks/usePageArrival";
import { useRouteAccess } from "../../hooks/useRouteAccess";
import { useScrollRestoration } from "../../hooks/useScrollRestoration";
import { useThemeColor } from "../../hooks/useThemeColor";
import { isAuthPath, isConnectPath, isSharedPath } from "../../utils/auth/accessRules";
import { ErrorState } from "../errorState/errorState";
import { PageLoading } from "../loading/pageLoading";
import { TabBar } from "../navigation/tabBar";
import { TopNav } from "../navigation/topNav";

/** The pages of the main navigation (the routes under `TabLayout`), which get the mobile tab bar */
const TAB_PATHS = new Set(["/", "/discover", "/meal-plan", "/shopping-list", "/settings", "/notifications"]);

/**
 * App frame: top navigation on desktop, centered page column, the tab bar on phones. Also the guard of every
 * page, and what names the tab and moves focus to the page's heading after a change of page, and puts the scroll position right (top for a new page, back where it was on going back).
 */
export const AppShell: FC = () => {
  const { t } = useTranslation();
  const isCookMode = useMatch("/recipe/:id/cook");
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const access = useRouteAccess();
  const { retry } = useAuth();
  const mainRef = useRef<HTMLElement>(null);
  useAppliedPreferences();
  useThemeColor();
  usePageArrival(mainRef);
  useScrollRestoration();
  if (access.kind === "redirect") return <Navigate to={access.to} replace />;
  const hasTabBar = access.kind === "allow" && TAB_PATHS.has(pathname);
  const hasNav = !isCookMode && !isAuthPath(pathname) && !isSharedPath(pathname) && !isConnectPath(pathname);
  return (
    // Lets HeroUI rows with an `href` (SettingsRow) navigate inside the app
    <RouterProvider navigate={(to) => void navigate(to)} useHref={useHref}>
      {hasNav && (
        // Focuses the page instead of following the hash, which the router would take for a navigation
        <a
          href="#main"
          className="skip-link"
          onClick={(event) => {
            event.preventDefault();
            mainRef.current?.focus();
          }}
        >
          {t("nav.skipToContent")}
        </a>
      )}
      {hasNav && <TopNav />}
      <div className={hasTabBar ? "app-column app-column--tab-bar" : "app-column"}>
        <main id="main" ref={mainRef} tabIndex={-1} className="flex flex-1 flex-col">
          {access.kind === "wait" ? (
            <PageLoading />
          ) : access.kind === "failed" ? (
            <ErrorState onRetry={() => void retry()} />
          ) : (
            <Suspense fallback={<PageLoading />}>
              <Outlet />
            </Suspense>
          )}
        </main>
        {/* Outside `main`: the navigation is a landmark of its own */}
        {hasTabBar && <TabBar />}
      </div>
    </RouterProvider>
  );
};

/** Groups the pages reachable from the main navigation; `AppShell` adds their tab bar. */
export const TabLayout: FC = () => (
  <div className="flex flex-1 flex-col">
    <Outlet />
  </div>
);
