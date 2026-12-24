import type { FC } from "react";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { ShareLinkRow } from "@/components/links/shareLinks/shareLinkRow";
import { RowsLoading } from "@/components/loading/rowsLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useMyShareLinks } from "./useMyShareLinks";

/** `/settings/shared-links`: the secret links the user made, each with a revoke button. */
export const SharedLinks: FC = () => {
  const { t } = useTranslation("sharing");
  const { links, error, retry, isPending, revoke } = useMyShareLinks();

  if (error) return <ErrorState onRetry={retry} />;

  return (
    <SubPage title={t("list.title")} backTo="/settings" intro={t("list.text")}>
      {!links ? (
        <RowsLoading trailing="button" />
      ) : links.length === 0 ? (
        <p className="hint px-1">{t("list.empty")}</p>
      ) : (
        <Card className="list-card">
          <ul aria-label={t("list.title")}>
            {links.map((link) => (
              <ShareLinkRow key={link.id} link={link} title={link.recipe.title} isDisabled={isPending} onRevoke={() => revoke(link.recipeId, link.id)} />
            ))}
          </ul>
        </Card>
      )}
    </SubPage>
  );
};
