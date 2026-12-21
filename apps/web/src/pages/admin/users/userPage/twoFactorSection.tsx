import type { FC } from "react";
import { Button } from "@heroui/react";
import { KeyRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { UserSection } from "./userSection";

interface TwoFactorSectionProps {
  name: string;
  isPending: boolean;
  onAskTurnOff: () => void;
}

/** For an account with two-factor authentication on: turn it off for someone who lost the authenticator and the backup codes. */
export const TwoFactorSection: FC<TwoFactorSectionProps> = ({ name, isPending, onAskTurnOff }) => {
  const { t } = useTranslation("admin");
  return (
    <UserSection icon={KeyRound} title={t("userPage.twoFactorTitle")}>
      <p className="hint">{t("userPage.twoFactorText", { name })}</p>
      <Button variant="secondary" isDisabled={isPending} onPress={onAskTurnOff}>
        {t("userPage.twoFactorTurnOff")}
      </Button>
    </UserSection>
  );
};
