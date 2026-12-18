import type { FC } from "react";
import { Suspense } from "react";
import { Navigate, Outlet, useLocation, useMatch } from "react-router";
import { useAuth } from "../../contexts/authContext";
import { useAppliedPreferences } from "../../hooks/useAppliedPreferences";
import { useRouteAccess } from "../../hooks/useRouteAccess";
import { useThemeColor } from "../../hooks/useThemeColor";
import { isAuthPath, isSharedPath } from "../../utils/auth/accessRules";
import { ErrorState } from "../errorState/errorState";
import { LoadingScreen } from "../loadingScreen/loadingScreen";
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
      {!isCookMode && !isAuthPath(pathname) && !isSharedPath(pathname) && <TopNav />}
      <main className="app-column">
        {access.kind === "wait" ? (
          <LoadingScreen />
        ) : access.kind === "failed" ? (
          <ErrorState onRetry={() => void retry()} />
        ) : (
          <Suspense fallback={<LoadingScreen />}>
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
