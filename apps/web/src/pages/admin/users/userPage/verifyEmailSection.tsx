import type { FC } from "react";
import { Button } from "@heroui/react";
import { MailCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { UserSection } from "./userSection";

interface VerifyEmailSectionProps {
  isPending: boolean;
  onVerify: () => void;
}

/** For an account whose email nobody confirmed (no SMTP): a provider login only links to a verified one. */
export const VerifyEmailSection: FC<VerifyEmailSectionProps> = ({ isPending, onVerify }) => {
  const { t } = useTranslation("admin");
  return (
    <UserSection icon={MailCheck} title={t("userPage.emailTitle")}>
      <p className="hint">{t("userPage.emailUnverified")}</p>
      <Button variant="secondary" isDisabled={isPending} onPress={onVerify}>
        {t("userPage.markEmailVerified")}
      </Button>
    </UserSection>
  );
};
