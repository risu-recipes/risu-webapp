import type { FC } from "react";
import { Button, toast } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { sendVerificationEmail } from "@/api/auth";
import { useToastAction } from "@/hooks/useToastAction";

interface EmailVerificationProps {
  email: string;
}

/** Under the email row while the address is not verified: says so and mails the link again. */
export const EmailVerification: FC<EmailVerificationProps> = ({ email }) => {
  const { t } = useTranslation("settings");
  const { isPending, run } = useToastAction();

  const send = () =>
    run(async () => {
      await sendVerificationEmail(email);
      toast.success(t("security.verificationSent"), { description: t("security.verificationSentDescription") });
    }, { failure: t("security.verificationFailed") });

  return (
    <div className="flex items-center justify-between gap-3 px-1">
      <p className="hint">{t("security.emailNotVerified")}</p>
      <Button variant="secondary" isPending={isPending} onPress={() => void send()}>
        {t("security.sendVerification")}
      </Button>
    </div>
  );
};
