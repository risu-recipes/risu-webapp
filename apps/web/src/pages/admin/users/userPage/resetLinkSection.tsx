import type { ResetLink } from "@risu/shared/admin";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { KeyRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CreatedLinkCard } from "../../../../components/createdLinkCard/createdLinkCard";
import { formatDateTime } from "../../../../utils/admin/formatDate";
import { UserSection } from "./userSection";

interface ResetLinkSectionProps {
  name: string;
  link: ResetLink | null;
  /** With email the server mails the link to the user and the admin never sees it */
  emailEnabled: boolean;
  isPending: boolean;
  onCreate: () => void;
}

/** Makes a password reset link: mailed to the user when email is set up, else shown once for the admin to copy and send. */
export const ResetLinkSection: FC<ResetLinkSectionProps> = ({ name, link, emailEnabled, isPending, onCreate }) => {
  const { t } = useTranslation("admin");
  const date = link ? formatDateTime(link.expiresAt) : "";
  return (
    <UserSection icon={KeyRound} title={t("userPage.resetTitle")}>
      {link?.link ? (
        <CreatedLinkCard title={t("userPage.resetLink")} link={link.link} hint={t("userPage.resetHint", { date, name })} />
      ) : link ? (
        <p className="hint">{t("userPage.resetSent", { date, name })}</p>
      ) : (
        <>
          <p className="hint">{t(emailEnabled ? "userPage.resetTextMail" : "userPage.resetText", { name })}</p>
          <Button variant="secondary" isDisabled={isPending} onPress={onCreate}>
            {t(emailEnabled ? "userPage.resetSend" : "userPage.resetCreate")}
          </Button>
        </>
      )}
    </UserSection>
  );
};
