import type { FC } from "react";
import { Button, buttonVariants } from "@heroui/react";
import { CloudOff, RefreshCw, SearchX } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { isApiRequestError } from "@/api/client";
import { ErrorState } from "@/components/states/errorState/errorState";
import { PageState } from "@/components/states/pageState/pageState";
import { useCommunities } from "@/hooks/useCommunities";

interface CommunityRecipeErrorProps {
  error: unknown;
  serverKey: string;
  onRetry: () => void;
}

/** Why a recipe of another server does not open: it is gone, its server does not answer or speaks another version, or anything else. */
export const CommunityRecipeError: FC<CommunityRecipeErrorProps> = ({ error, serverKey, onRetry }) => {
  const { t } = useTranslation(["communities", "common"]);
  const server = useCommunities().flatMap(({ servers }) => servers).find(({ key }) => key === serverKey);
  const code = isApiRequestError(error) ? error.code : undefined;
  // Gone as well when its server has left the community
  const isGone = code === "not_found" || code === "community_unknown";
  const toDiscover = <Link to="/discover" className={buttonVariants({ variant: isGone ? "primary" : "secondary" })}>{t("recipe.toDiscover")}</Link>;
  if (isGone) {
    return <PageState icon={SearchX} title={t("recipe.goneTitle")} actions={toDiscover}>{t("recipe.goneText")}</PageState>;
  }
  if (code === "server_needs_update") {
    return <PageState icon={RefreshCw} title={t("recipe.needsUpdateTitle")} actions={toDiscover}>{t("recipe.needsUpdateText")}</PageState>;
  }
  if (code === "server_unreachable") {
    return (
      <PageState
        icon={CloudOff}
        title={server ? t("recipe.unreachableTitle", { server: server.name }) : t("recipe.unreachableTitleUnknown")}
        actions={(
          <>
            {toDiscover}
            <Button variant="primary" onPress={onRetry}>{t("common:actions.tryAgain")}</Button>
          </>
        )}
      >
        {t("recipe.unreachableText")}
      </PageState>
    );
  }
  return <ErrorState onRetry={onRetry} />;
};
