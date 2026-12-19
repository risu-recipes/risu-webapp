import type { FC } from "react";
import { Button } from "@heroui/react";
import { KeyRound } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../../components/confirmDialog/confirmDialog";
import { SheetSection } from "./sheetSection";

interface TwoFactorSectionProps {
  name: string;
  isPending: boolean;
  onTurnOff: () => Promise<void>;
}

/** For an account with two-factor authentication on: turn it off for someone who lost the authenticator and the backup codes. */
export const TwoFactorSection: FC<TwoFactorSectionProps> = ({ name, isPending, onTurnOff }) => {
  const { t } = useTranslation("admin");
  const [isConfirming, setIsConfirming] = useState(false);
  return (
    <SheetSection icon={KeyRound} title={t("sheet.twoFactorTitle")}>
      <p className="hint">{t("sheet.twoFactorText", { name })}</p>
      <Button variant="secondary" isDisabled={isPending} onPress={() => setIsConfirming(true)}>
        {t("sheet.twoFactorTurnOff")}
      </Button>
      <ConfirmDialog
        isOpen={isConfirming}
        onClose={() => setIsConfirming(false)}
        title={t("sheet.twoFactorConfirmTitle", { name })}
        confirmLabel={t("sheet.twoFactorTurnOff")}
        isPending={isPending}
        onConfirm={async () => {
          await onTurnOff();
          setIsConfirming(false);
        }}
      >
        <p>{t("sheet.twoFactorConfirmText", { name })}</p>
      </ConfirmDialog>
    </SheetSection>
  );
};
