import type { ResetLink } from "@risu/shared/admin";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { KeyRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CopyField } from "../../../../components/copyField/copyField";
import { formatDateTime } from "../../../../utils/admin/formatDate";
import { SheetSection } from "./sheetSection";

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
    <SheetSection icon={KeyRound} title={t("sheet.resetTitle")}>
      {link?.link ? (
        <>
          <CopyField value={link.link} label={t("sheet.resetLink")} copyLabel={t("sheet.copy")} messages={{ success: t("sheet.copied"), failure: t("sheet.copyFailed") }} />
          <p className="hint">{t("sheet.resetHint", { date, name })}</p>
        </>
      ) : link ? (
        <p className="hint">{t("sheet.resetSent", { date, name })}</p>
      ) : (
        <>
          <p className="hint">{t(emailEnabled ? "sheet.resetTextMail" : "sheet.resetText", { name })}</p>
          <Button variant="secondary" isDisabled={isPending} onPress={onCreate}>
            {t(emailEnabled ? "sheet.resetSend" : "sheet.resetCreate")}
          </Button>
        </>
      )}
    </SheetSection>
  );
};
