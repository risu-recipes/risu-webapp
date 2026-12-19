import type { FC } from "react";
import { Button, toast } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { sendVerificationEmail } from "../../../../api/auth";
import { accountErrorMessage } from "../../../../utils/auth/accountErrorMessage";

interface EmailVerificationProps {
  email: string;
}

/** Under the email row while the address is not verified: says so and mails the link again. */
export const EmailVerification: FC<EmailVerificationProps> = ({ email }) => {
  const { t } = useTranslation("settings");
  const [isPending, setIsPending] = useState(false);

  const send = async () => {
    setIsPending(true);
    try {
      await sendVerificationEmail(email);
      toast.success(t("security.verificationSent"), { description: t("security.verificationSentDescription") });
    } catch (error) {
      console.error(error);
      toast.danger(accountErrorMessage(error, t("security.verificationFailed")));
    } finally {
      setIsPending(false);
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 px-1">
      <p className="hint">{t("security.emailNotVerified")}</p>
      <Button variant="secondary" isPending={isPending} onPress={() => void send()}>
        {t("security.sendVerification")}
      </Button>
    </div>
  );
};
