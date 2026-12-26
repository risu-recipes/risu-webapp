import type { FC } from "react";
import { RouterProvider } from "@heroui/react";
import { Suspense, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, Outlet, useLocation, useMatch, useMatches, useNavigate } from "react-router";
import { useAuth } from "@/contexts/authContext";
import { useInstance } from "@/hooks/useInstance";
import { isAuthPath, isConnectPath, isSharedPath } from "@/utils/auth/accessRules";
import { selectionIdOf } from "@/utils/selectingState";
import { PageLoading } from "../loading/pageLoading";
import { TabBar } from "../navigation/tabBar";
import { TopNav } from "../navigation/topNav";
import { ErrorState } from "../states/errorState/errorState";
import { useAppHref } from "./useAppHref";
import { useAppliedPreferences } from "./useAppliedPreferences";
import { useAppUpdate } from "./useAppUpdate";
import { usePageArrival } from "./usePageArrival";
import { useRouteAccess } from "./useRouteAccess";
import { useScrollRestoration } from "./useScrollRestoration";
import { useThemeColor } from "./useThemeColor";

/** What a route says about the frame around its pages (its `handle` in the router) */
export interface RouteFrame {
  /** A page of the main navigation, which gets the mobile tab bar */
  hasTabBar?: boolean;
}

/**
 * App frame: top navigation on desktop, centered page column, the tab bar on phones. Also the guard of every
 * page, and what names the tab and moves focus to the page's heading after a change of page, and puts the scroll position right (top for a new page, back where it was on going back).
 */
export const AppShell: FC = () => {
  const { t } = useTranslation();
  const isCookingOwn = useMatch("/recipe/:id/cook");
  const isCookingRemote = useMatch("/communities/:key/recipe/:id/cook");
  const isCookMode = isCookingOwn ?? isCookingRemote;
  const { pathname, state } = useLocation();
  const isTabPage = useMatches().some(({ handle }) => (handle as RouteFrame | undefined)?.hasTabBar);
  const navigate = useNavigate();
  const access = useRouteAccess();
  const { user, retry: retrySession } = useAuth();
  const { retry: retryInstance } = useInstance();
  const mainRef = useRef<HTMLElement>(null);
  useAppliedPreferences();
  useThemeColor();
  usePageArrival(mainRef);
  useAppUpdate();
  useScrollRestoration();
  // Both are asked again: what the instance shows to visitors decides where someone without a session goes
  const retry = () => {
    retryInstance();
    void retrySession();
  };
  if (access.kind === "redirect") return <Navigate to={access.to} replace />;
  const hasTabBar = access.kind === "allow" && isTabPage;
  // Its place is taken by the bar with the actions for the selected recipes
  const isSelecting = user !== null && selectionIdOf(state) !== undefined;
  const hasNav = !isCookMode && !isAuthPath(pathname) && !isSharedPath(pathname) && !isConnectPath(pathname);
  return (
    // Lets HeroUI rows with an `href` (SettingsRow) navigate inside the app
    <RouterProvider navigate={(to) => void navigate(to)} useHref={useAppHref}>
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
            <ErrorState onRetry={retry} />
          ) : (
            <Suspense fallback={<PageLoading />}>
              <Outlet />
            </Suspense>
          )}
        </main>
        {/* Outside `main`: the navigation is a landmark of its own */}
        {hasTabBar && !isSelecting && <TabBar />}
      </div>
    </RouterProvider>
  );
};
