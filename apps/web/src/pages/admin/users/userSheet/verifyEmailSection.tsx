import type { FC } from "react";
import { Button } from "@heroui/react";
import { MailCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SheetSection } from "./sheetSection";

interface VerifyEmailSectionProps {
  isPending: boolean;
  onVerify: () => void;
}

/** For an account whose email nobody confirmed (no SMTP): a provider login only links to a verified one. */
export const VerifyEmailSection: FC<VerifyEmailSectionProps> = ({ isPending, onVerify }) => {
  const { t } = useTranslation("admin");
  return (
    <SheetSection icon={MailCheck} title={t("sheet.emailTitle")}>
      <p className="hint">{t("sheet.emailUnverified")}</p>
      <Button variant="secondary" isDisabled={isPending} onPress={onVerify}>
        {t("sheet.markEmailVerified")}
      </Button>
    </SheetSection>
  );
};
