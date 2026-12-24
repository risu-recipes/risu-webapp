import type { SmtpStatus } from "@risu/shared/instance";
import type { FC } from "react";
import { Card, toast } from "@heroui/react";
import { Mail } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AsyncButton } from "@/components/buttons/asyncButton/asyncButton";

interface SmtpCardProps {
  smtp: SmtpStatus;
  isPending: boolean;
  /** Sends the test mail; resolves with the address it went to ("" when it failed) */
  onSendTest: () => Promise<string>;
}

/** Whether email is set up (no credentials shown), with a button that sends the admin a test mail. */
export const SmtpCard: FC<SmtpCardProps> = ({ smtp, isPending, onSendTest }) => {
  const { t } = useTranslation("admin");

  const handleSend = async () => {
    const sentTo = await onSendTest();
    if (sentTo) toast.success(t("settings.testSent", { email: sentTo }));
  };

  return (
    <Card className="gap-3">
      <div className="flex items-center gap-2">
        <span className={`size-2.5 rounded-full ${smtp.enabled ? "bg-to-try" : "bg-needs-work"}`} aria-hidden />
        <p className="row-title">{smtp.enabled ? t("settings.smtpOn") : t("settings.smtpOff")}</p>
        {smtp.enabled && <span className="hint">{smtp.host}</span>}
      </div>
      {smtp.enabled ? (
        smtp.from && <p className="hint">{t("settings.smtpFrom", { from: smtp.from })}</p>
      ) : (
        <p className="hint">{t("settings.smtpOffText")}</p>
      )}
      <div>
        <AsyncButton variant="secondary" isDisabled={!smtp.enabled || isPending} onPress={handleSend}>
          <Mail />
          {t("settings.sendTest")}
        </AsyncButton>
      </div>
      {!smtp.enabled && <p className="hint">{t("settings.sendTestHint")}</p>}
    </Card>
  );
};
