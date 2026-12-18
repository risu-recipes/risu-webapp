import type { FC } from "react";
import type { TwoFactorSetup } from "../../../api/auth";
import { Card, InputOTP } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { BackupCodes } from "../../../components/backupCodes/backupCodes";
import { QrCode } from "../../../components/qrCode/qrCode";
import { StepNumber } from "../../../components/stepNumber/stepNumber";
import { TOTP_LENGTH } from "../../../utils/auth/twoFactorCode";
import { groupSecret, totpSecretOf } from "../../../utils/auth/twoFactorSetup";

interface SetupCardsProps {
  setup: TwoFactorSetup;
  code: string;
  onCodeChange: (code: string) => void;
  isPending: boolean;
  hasError: boolean;
}

const StepTitle: FC<{ step: number; title: string }> = ({ step, title }) => (
  <div className="flex items-center gap-2.5">
    <StepNumber step={step} />
    <h2 className="section-title">{title}</h2>
  </div>
);

/** The three steps: scan the code, enter the first code, save the backup codes. */
export const SetupCards: FC<SetupCardsProps> = ({ setup, code, onCodeChange, isPending, hasError }) => {
  const { t } = useTranslation("settings");
  return (
    <>
      <Card className="gap-3">
        <StepTitle step={1} title={t("twoFactorSetup.scanTitle")} />
        <p className="hint">{t("twoFactorSetup.scanText")}</p>
        <QrCode value={setup.totpURI} label={t("twoFactorSetup.qrLabel")} />
        <p className="hint text-center">{t("twoFactorSetup.cantScan")}</p>
        <p className="text-center font-mono text-sm font-semibold tracking-wider" data-testid="totp-secret">
          {groupSecret(totpSecretOf(setup.totpURI))}
        </p>
      </Card>

      <Card className="gap-3">
        <StepTitle step={2} title={t("twoFactorSetup.codeTitle")} />
        <InputOTP
          maxLength={TOTP_LENGTH}
          value={code}
          onChange={onCodeChange}
          isDisabled={isPending}
          isInvalid={hasError}
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label={t("twoFactorSetup.codeLabel")}
          className="justify-center"
        >
          <InputOTP.Group>
            {Array.from({ length: TOTP_LENGTH }, (_, index) => (
              <InputOTP.Slot key={index} index={index} />
            ))}
          </InputOTP.Group>
        </InputOTP>
      </Card>

      <Card className="gap-3">
        <StepTitle step={3} title={t("twoFactorSetup.backupTitle")} />
        <p className="hint">{t("twoFactorSetup.backupText")}</p>
        <BackupCodes codes={setup.backupCodes} />
      </Card>
    </>
  );
};
