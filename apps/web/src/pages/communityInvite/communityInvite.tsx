import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { CopyField } from "@/components/links/copyField/copyField";

/** `/community/:token`: what someone sees who opens the invite link of a community in the browser. It is meant to be pasted on their own server. */
export const CommunityInvite: FC = () => {
  const { t } = useTranslation(["communities", "common"]);
  return (
    <SubPage title={t("invitePage.title")} intro={t("invitePage.text")}>
      <CopyField
        value={`${window.location.origin}${window.location.pathname}`}
        label={t("invitePage.link")}
        copyLabel={t("common:createdLink.copy")}
        messages={{ success: t("common:createdLink.copied"), failure: t("common:createdLink.copyFailed") }}
      />
    </SubPage>
  );
};
