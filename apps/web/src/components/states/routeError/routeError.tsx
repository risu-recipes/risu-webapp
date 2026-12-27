import type { FC } from "react";
import { Button } from "@heroui/react";
import { RefreshCw, WifiOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useRouteError } from "react-router";
import { AsyncButton } from "@/components/buttons/asyncButton/asyncButton";
import { isServerReachable, PageUnreachableError } from "@/utils/loadPageCode";
import { ErrorState } from "../errorState/errorState";
import { PageState } from "../pageState/pageState";

/** The page's code could not be fetched, usually a file of an older release that is gone after an update */
export function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && /dynamically imported module|module script failed|Unable to preload CSS/i.test(error.message);
}

/** Reloading with no server would end on the browser's error page */
async function reloadWhenReachable(): Promise<void> {
  if (await isServerReachable()) window.location.reload();
}

export const RouteError: FC = () => {
  const { t } = useTranslation();
  const error = useRouteError();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  console.error(error);

  if (error instanceof PageUnreachableError) {
    return (
      <PageState
        icon={WifiOff}
        title={t("errorState.unreachableTitle")}
        actions={<AsyncButton variant="primary" onPress={reloadWhenReachable}>{t("actions.tryAgain")}</AsyncButton>}
      >
        {t("errorState.unreachableDescription")}
      </PageState>
    );
  }
  if (isChunkLoadError(error)) {
    return (
      <PageState
        icon={RefreshCw}
        title={t("errorState.updateTitle")}
        actions={<Button variant="primary" onPress={() => window.location.reload()}>{t("actions.reload")}</Button>}
      >
        {t("errorState.updateDescription")}
      </PageState>
    );
  }
  // Navigating again clears the error
  return <ErrorState onRetry={() => void navigate(`${pathname}${search}`, { replace: true })} />;
};
