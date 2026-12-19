import type { FC, FormEvent } from "react";
import { Button, Form, Input, InputOTP, Label, TextField } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { AuthNotice } from "../../components/authNotice/authNotice";
import { AuthPage } from "../../components/authPage/authPage";
import { loginPath } from "../../utils/auth/accessRules";
import { isCodeComplete, TOTP_LENGTH } from "../../utils/auth/twoFactorCode";
import { useTwoFactor } from "./useTwoFactor";

/** `/login/2fa`: the code of the authenticator app (sent as soon as it is complete) or a backup code. */
export const TwoFactor: FC = () => {
  const { t } = useTranslation("auth");
  const [searchParams] = useSearchParams();
  const { code, isBackup, isPending, error, changeCode, verify, toggleBackup } = useTwoFactor();

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void verify(code);
  };

  return (
    <AuthPage
      title={t("twoFactor.title")}
      text={isBackup ? t("twoFactor.backupText") : t("twoFactor.text")}
      footer={(
        <Link to={loginPath(searchParams.get("returnTo"))} className="text-link">
          {t("backToLogin")}
        </Link>
      )}
    >
      <Form className="flex flex-col gap-3.5" validationBehavior="aria" onSubmit={onSubmit}>
        {error && <AuthNotice status="danger">{error}</AuthNotice>}
        {isBackup ? (
          <TextField fullWidth value={code} onChange={changeCode} autoFocus>
            <Label>{t("twoFactor.backupCode")}</Label>
            <Input autoComplete="one-time-code" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          </TextField>
        ) : (
          <InputOTP
            maxLength={TOTP_LENGTH}
            value={code}
            onChange={changeCode}
            onComplete={(value) => void verify(value)}
            isDisabled={isPending}
            isInvalid={!!error}
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label={t("twoFactor.code")}
            autoFocus
            className="justify-center"
          >
            <InputOTP.Group>
              {Array.from({ length: TOTP_LENGTH }, (_, index) => (
                <InputOTP.Slot key={index} index={index} />
              ))}
            </InputOTP.Group>
          </InputOTP>
        )}
        <Button variant="primary" type="submit" fullWidth isPending={isPending} isDisabled={!isCodeComplete(code, isBackup)}>
          {t("twoFactor.submit")}
        </Button>
        <Button variant="ghost" fullWidth isDisabled={isPending} onPress={toggleBackup}>
          {isBackup ? t("twoFactor.useApp") : t("twoFactor.useBackup")}
        </Button>
      </Form>
    </AuthPage>
  );
};
