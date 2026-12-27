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

export interface RouteFrame {
  hasTabBar?: boolean;
}

/** Also guards every page, sets the tab title, focus and scroll position on page change */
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
  // Ask both again: instance visibility decides where a visitor goes
  const retry = () => {
    retryInstance();
    void retrySession();
  };
  if (access.kind === "redirect") return <Navigate to={access.to} replace />;
  const hasTabBar = access.kind === "allow" && isTabPage;
  // The selection action bar replaces the tab bar
  const isSelecting = user !== null && selectionIdOf(state) !== undefined;
  const hasNav = !isCookMode && !isAuthPath(pathname) && !isSharedPath(pathname) && !isConnectPath(pathname);
  return (
    // Lets HeroUI rows with an `href` (SettingsRow) navigate inside the app
    <RouterProvider navigate={(to) => void navigate(to)} useHref={useAppHref}>
      {hasNav && (
        // The router would treat following the hash as navigation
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
        {hasTabBar && !isSelecting && <TabBar />}
      </div>
    </RouterProvider>
  );
};
