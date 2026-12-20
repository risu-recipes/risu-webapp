import type { CreatedInvite as CreatedInviteData } from "@risu/shared/admin";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { CreatedLinkCard } from "../../../components/createdLinkCard/createdLinkCard";
import { Notice } from "../../../components/notice/notice";

interface CreatedInviteProps {
  invite: CreatedInviteData;
  onDismiss: () => void;
}

/** The link of the invite just made, with a button to copy it; it is not shown again. */
export const CreatedInvite: FC<CreatedInviteProps> = ({ invite, onDismiss }) => {
  const { t } = useTranslation("admin");
  return (
    <CreatedLinkCard title={t("invites.linkTitle")} link={invite.link} onClose={onDismiss}>
      {invite.emailStatus === "sent" && <Notice>{t("invites.emailSent", { email: invite.email })}</Notice>}
      {invite.emailStatus === "failed" && <Notice status="warning">{t("invites.emailFailed", { email: invite.email })}</Notice>}
    </CreatedLinkCard>
  );
};
