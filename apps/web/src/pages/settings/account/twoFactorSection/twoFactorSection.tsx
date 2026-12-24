import type { FC } from "react";
import { Button, Card, ListBox, toast } from "@heroui/react";
import { KeyRound, ShieldCheck, ShieldOff, ShieldX } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { newBackupCodes, turnOffTwoFactor } from "../../../../api/auth";
import { SettingsRow } from "../../../../components/settingsRow/settingsRow";
import { useAuth } from "../../../../contexts/authContext";
import { PasswordPromptDialog } from "../passwordPromptDialog/passwordPromptDialog";
import { BackupCodesDialog } from "./backupCodesDialog";

interface TwoFactorSectionProps {
  /** Two-factor asks for the password, so an account without one cannot turn it on */
  hasPassword: boolean;
}

type Prompt = "turnOff" | "newCodes" | null;

/** Whether two-factor is on, with the way to set it up, or rows to renew the backup codes and (in red) turn it off. */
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
        {!isOn && hasPassword && (
          <Button variant="primary" onPress={() => navigate("/settings/account/two-factor/setup")}>
            {t("twoFactor.turnOn")}
          </Button>
        )}
      </Card>

      {isOn && (
        <>
          <Card className="list-card">
            <ListBox aria-label={t("twoFactor.newCodes")}>
              <SettingsRow id="new-codes" icon={<KeyRound />} title={t("twoFactor.newCodes")} onPress={() => setPrompt("newCodes")} />
            </ListBox>
          </Card>
          <Card className="list-card">
            <ListBox aria-label={t("twoFactor.turnOff")}>
              <SettingsRow id="turn-off" variant="danger" icon={<ShieldX />} title={t("twoFactor.turnOff")} onPress={() => setPrompt("turnOff")} />
            </ListBox>
          </Card>
        </>
      )}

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
