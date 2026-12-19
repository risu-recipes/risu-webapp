import type { FC } from "react";
import { Button } from "@heroui/react";
import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useRouteError } from "react-router";
import { ErrorState } from "../errorState/errorState";
import { PageState } from "../pageState/pageState";

/** The page's code could not be fetched, usually a file of an older release that is gone after an update */
export function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && /dynamically imported module|module script failed|Unable to preload CSS/i.test(error.message);
}

/** A page that failed while showing: in the app's frame and language, with a way to try again. */
export const RouteError: FC = () => {
  const { t } = useTranslation();
  const error = useRouteError();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  console.error(error);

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
  // Navigating again clears the error and shows the page anew
  return <ErrorState onRetry={() => void navigate(`${pathname}${search}`, { replace: true })} />;
};
