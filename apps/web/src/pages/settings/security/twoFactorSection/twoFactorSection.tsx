import type { FC } from "react";
import { Button, Card, toast } from "@heroui/react";
import { ShieldCheck, ShieldOff } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { newBackupCodes, turnOffTwoFactor } from "../../../../api/auth";
import { useAuth } from "../../../../contexts/authContext";
import { PasswordPromptDialog } from "../passwordPromptDialog/passwordPromptDialog";
import { BackupCodesDialog } from "./backupCodesDialog";

interface TwoFactorSectionProps {
  /** Two-factor asks for the password, so an account without one cannot turn it on */
  hasPassword: boolean;
}

type Prompt = "turnOff" | "newCodes" | null;

/** Whether two-factor is on, with the way to set it up, renew the backup codes or turn it off. */
export const TwoFactorSection: FC<TwoFactorSectionProps> = ({ hasPassword }) => {
  const { t } = useTranslation("settings");
  const navigate = useNavigate();
  const { user, refresh } = useAuth();
  const [prompt, setPrompt] = useState<Prompt>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const isOn = user?.twoFactorEnabled === true;

  const turnOff = async (password: string) => {
    await turnOffTwoFactor(password);
    await refresh();
    toast.success(t("twoFactor.turnedOff"));
  };

  const makeCodes = async (password: string) => {
    setCodes(await newBackupCodes(password));
  };

  return (
    <>
      <Card className="gap-3">
        <div className="flex items-center gap-3">
          {isOn ? <ShieldCheck className="text-to-try size-6 shrink-0" aria-hidden /> : <ShieldOff className="text-muted size-6 shrink-0" aria-hidden />}
          <div className="flex min-w-0 flex-col">
            <p className="row-title">{isOn ? t("twoFactor.on") : t("twoFactor.off")}</p>
            <p className="hint">{isOn ? t("twoFactor.onText") : hasPassword ? t("twoFactor.offText") : t("twoFactor.needsPassword")}</p>
          </div>
        </div>
        {isOn ? (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onPress={() => setPrompt("newCodes")}>
              {t("twoFactor.newCodes")}
            </Button>
            <Button variant="danger-soft" onPress={() => setPrompt("turnOff")}>
              {t("twoFactor.turnOff")}
            </Button>
          </div>
        ) : (
          hasPassword && (
            <Button variant="primary" onPress={() => navigate("/settings/security/two-factor")}>
              {t("twoFactor.turnOn")}
            </Button>
          )
        )}
      </Card>

      <PasswordPromptDialog
        isOpen={prompt === "turnOff"}
        onOpenChange={(open) => !open && setPrompt(null)}
        title={t("twoFactor.turnOffTitle")}
        text={t("twoFactor.turnOffText")}
        submitLabel={t("twoFactor.turnOff")}
        formId="turn-off-two-factor"
        onConfirm={turnOff}
      />
      <PasswordPromptDialog
        isOpen={prompt === "newCodes"}
        onOpenChange={(open) => !open && setPrompt(null)}
        title={t("twoFactor.newCodesTitle")}
        text={t("twoFactor.newCodesText")}
        submitLabel={t("twoFactor.newCodesSubmit")}
        formId="new-backup-codes"
        onConfirm={makeCodes}
      />
      <BackupCodesDialog codes={codes} onClose={() => setCodes(null)} />
    </>
  );
};
