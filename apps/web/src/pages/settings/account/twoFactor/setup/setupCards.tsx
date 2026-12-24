import type { FC } from "react";
import type { TwoFactorSetup } from "@/api/auth";
import { Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { CodeInput } from "@/components/fields/codeInput/codeInput";
import { StepNumber } from "@/components/recipe/stepNumber/stepNumber";
import { groupSecret, totpSecretOf } from "@/utils/auth/twoFactorSetup";
import { QrCode } from "./qrCode";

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

/** The two steps before it is on: scan the code, enter the first code. The backup codes come after (`BackupStep`). */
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
        <CodeInput label={t("twoFactorSetup.codeLabel")} value={code} onChange={onCodeChange} isDisabled={isPending} isInvalid={hasError} />
      </Card>
    </>
  );
};
