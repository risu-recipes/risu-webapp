import type { FC } from "react";
import { Suspense } from "react";
import { Navigate, Outlet, useLocation, useMatch } from "react-router";
import { useAuth } from "../../contexts/authContext";
import { useAppliedPreferences } from "../../hooks/useAppliedPreferences";
import { useRouteAccess } from "../../hooks/useRouteAccess";
import { useThemeColor } from "../../hooks/useThemeColor";
import { isAuthPath, isConnectPath, isSharedPath } from "../../utils/auth/accessRules";
import { ErrorState } from "../errorState/errorState";
import { PageLoading } from "../loading/pageLoading";
import { TabBar } from "../navigation/tabBar";
import { TopNav } from "../navigation/topNav";

/** App frame: top navigation on desktop, centered page column. Also the guard of every page. */
export const AppShell: FC = () => {
  const isCookMode = useMatch("/recipe/:id/cook");
  const { pathname } = useLocation();
  const access = useRouteAccess();
  const { retry } = useAuth();
  useAppliedPreferences();
  useThemeColor();
  if (access.kind === "redirect") return <Navigate to={access.to} replace />;
  return (
    <>
      {!isCookMode && !isAuthPath(pathname) && !isSharedPath(pathname) && !isConnectPath(pathname) && <TopNav />}
      <main className="app-column">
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
    </>
  );
};

/** Pages reachable from the main navigation; adds the mobile tab bar. */
export const TabLayout: FC = () => {
  return (
    <>
      <div className="flex flex-1 flex-col">
        <Outlet />
      </div>
      <TabBar />
    </>
  );
};
