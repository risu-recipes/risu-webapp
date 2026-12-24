import type { FC, FormEvent } from "react";
import { Button, Form } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ActionFooter } from "../../../components/actionFooter/actionFooter";
import { Notice } from "../../../components/notice/notice";
import { PasswordField } from "../../../components/passwordField/passwordField";
import { SubPage } from "../../../components/subPage/subPage";
import { i18n } from "../../../i18n/i18n";
import { isCodeComplete } from "../../../utils/auth/twoFactorCode";
import { BackupStep } from "./backupStep";
import { SetupCards } from "./setupCards";
import { useTwoFactorSetup } from "./useTwoFactorSetup";

/**
 * `/settings/account/two-factor/setup`: confirm the password, scan the code, enter the first code; once it is on, the backup
 * codes in a step of their own, left with "Done". The code is sent with the button only, so a typo in the last digit
 * cannot turn it on by itself.
 */
export const TwoFactorSetup: FC = () => {
  const { t } = useTranslation(["settings", "common"]);
  const { setup, isOn, isPending, error, clearError, start, confirm, cancel, finish } = useTwoFactorSetup();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const handleStart = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!password) {
      setPasswordError(i18n.t("common:validation.currentPasswordRequired"));
      return;
    }
    setPasswordError("");
    void start(password);
  };

  const handleCode = (value: string) => {
    setCode(value);
    if (error) clearError();
  };

  const submitCode = async (value: string) => {
    if (!isCodeComplete(value, false)) return;
    await confirm(value);
    setCode("");
  };

  if (!setup) {
    return (
      <SubPage pageFooter={false} title={t("twoFactorSetup.title")} backTo="/settings/account/two-factor">
        <Form className="flex flex-col gap-3.5" validationBehavior="aria" onSubmit={handleStart}>
          <p className="hint">{t("twoFactorSetup.passwordText")}</p>
          {error && <Notice status="danger">{error}</Notice>}
          <PasswordField label={t("accountDialog.currentPassword")} value={password} onChange={setPassword} error={passwordError} autoComplete="current-password" />
          <Button type="submit" variant="primary" fullWidth isPending={isPending}>
            {t("twoFactorSetup.start")}
          </Button>
        </Form>
      </SubPage>
    );
  }

  if (isOn) {
    return (
      <SubPage
        pageFooter={false}
        title={t("twoFactorSetup.title")}
        backTo="/settings/account/two-factor"
        footer={(
          <ActionFooter>
            <Button variant="primary" fullWidth onPress={finish}>
              {t("twoFactorSetup.done")}
            </Button>
          </ActionFooter>
        )}
      >
        <BackupStep codes={setup.backupCodes} />
      </SubPage>
    );
  }

  return (
    <SubPage
      pageFooter={false}
      title={t("twoFactorSetup.title")}
      backTo="/settings/account/two-factor"
      footer={(
        <ActionFooter>
          <Button variant="secondary" className="flex-1" onPress={cancel}>
            {t("twoFactorSetup.cancel")}
          </Button>
          <Button variant="primary" className="flex-1" isPending={isPending} isDisabled={!isCodeComplete(code, false)} onPress={() => void submitCode(code)}>
            {t("twoFactorSetup.turnOn")}
          </Button>
        </ActionFooter>
      )}
    >
      {error && <Notice status="danger">{error}</Notice>}
      <SetupCards setup={setup} code={code} onCodeChange={handleCode} isPending={isPending} hasError={!!error} />
    </SubPage>
  );
};
