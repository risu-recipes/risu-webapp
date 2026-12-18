import type { FC } from "react";
import { Button, buttonVariants, toast } from "@heroui/react";
import { MailCheck } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";
import { requestPasswordReset } from "../../../api/auth";
import { AuthNotice } from "../../../components/authNotice/authNotice";
import { AuthPage } from "../../../components/authPage/authPage";
import { useAuthAction } from "../../../hooks/useAuthAction";

interface ForgotPasswordSentProps {
  email: string;
}

/** "Check your inbox", shown whether or not an account exists for the address */
export const ForgotPasswordSent: FC<ForgotPasswordSentProps> = ({ email }) => {
  const { t } = useTranslation("auth");
  const { isPending, error, run } = useAuthAction({ keepPending: false });

  const resend = async () => {
    if (await run(() => requestPasswordReset(email), t("forgotPassword.failed"))) {
      toast.success(t("forgotPassword.resent"));
    }
  };

  return (
    <AuthPage title={t("forgotPassword.sentTitle")}>
      <div className="flex flex-col items-center gap-3.5 text-center">
        <span className="bg-default text-accent-ink flex size-12 items-center justify-center rounded-full">
          <MailCheck className="size-6" />
        </span>
        <p className="text-muted">
          <Trans t={t} i18nKey="forgotPassword.sentText" values={{ email }} components={{ strong: <strong className="text-foreground" /> }} />
        </p>
      </div>
      {error && <AuthNotice status="danger">{error}</AuthNotice>}
      <div className="flex flex-col gap-2.5">
        <Link to="/login" className={buttonVariants({ variant: "primary", fullWidth: true })}>
          {t("backToLogin")}
        </Link>
        <Button variant="outline" fullWidth isPending={isPending} onPress={() => void resend()}>
          {t("forgotPassword.resend")}
        </Button>
      </div>
    </AuthPage>
  );
};
