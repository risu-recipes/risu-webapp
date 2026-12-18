import type { CreatedInvite as CreatedInviteData } from "@risu/shared/admin";
import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { AuthNotice } from "../../../components/authNotice/authNotice";
import { CopyField } from "../../../components/copyField/copyField";

interface CreatedInviteProps {
  invite: CreatedInviteData;
  onDismiss: () => void;
}

/** The link of the invite just made, with a button to copy it; it is not shown again. */
export const CreatedInvite: FC<CreatedInviteProps> = ({ invite, onDismiss }) => {
  const { t } = useTranslation("admin");
  return (
    <Card className="gap-3" role="region" aria-label={t("invites.linkTitle")}>
      <h2 className="section-title">{t("invites.linkTitle")}</h2>
      <p className="hint">{t("invites.linkText")}</p>
      <CopyField value={invite.link} label={t("invites.linkTitle")} copyLabel={t("invites.copy")} messages={{ success: t("invites.copied"), failure: t("invites.copyFailed") }} />
      {invite.emailStatus === "sent" && <AuthNotice>{t("invites.emailSent", { email: invite.email })}</AuthNotice>}
      {invite.emailStatus === "failed" && <AuthNotice status="warning">{t("invites.emailFailed", { email: invite.email })}</AuthNotice>}
      <Button variant="ghost" onPress={onDismiss}>
        {t("sheet.close")}
      </Button>
    </Card>
  );
};
