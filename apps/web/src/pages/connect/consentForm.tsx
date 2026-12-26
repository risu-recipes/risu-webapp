import type { ConnectRequest, ConsentResult } from "@risu/shared/mcpAccess";
import type { FC } from "react";
import { defaultAccessDays, defaultAreaAccess } from "@risu/shared/mcpAccess";
import { shownName } from "@risu/shared/user";
import { Trans, useTranslation } from "react-i18next";
import { signOutOfSession } from "@/api/auth";
import { allowConnect, denyConnect } from "@/api/oauth";
import { AuthPage } from "@/components/auth/authPage/authPage";
import { ConnectHeader } from "@/components/auth/connectHeader/connectHeader";
import { AsyncButton } from "@/components/buttons/asyncButton/asyncButton";
import { AccessFields } from "@/components/fields/accessPicker/accessFields";
import { useAccessChoice } from "@/components/fields/accessPicker/useAccessChoice";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { useAuth } from "@/contexts/authContext";
import { useToastAction } from "@/hooks/useToastAction";
import { loginPath } from "@/utils/auth/accessRules";
import { clearDeviceData } from "@/utils/clearDeviceData";
import { connectPath } from "@/utils/integrations/connect";

interface ConsentFormProps {
  requestId: string;
  request: ConnectRequest;
  onAllowed: (result: ConsentResult) => void;
}

/** What the app may do, area by area, and for how long; Allow sends the browser back to the app with a code. */
export const ConsentForm: FC<ConsentFormProps> = ({ requestId, request, onAllowed }) => {
  const { t } = useTranslation("integrations");
  const { user } = useAuth();
  const choice = useAccessChoice({ access: defaultAreaAccess, ends: defaultAccessDays });
  const { isPending, run } = useToastAction();
  const name = request.clientName;

  const allow = () => run(async () => onAllowed(await allowConnect(requestId, { scopes: choice.scopes, days: choice.days ?? defaultAccessDays })), { failure: t("connect.allowFailed") });
  const cancel = () => run(async () => window.location.assign((await denyConnect(requestId)).redirectTo), { failure: t("connect.cancelFailed") });
  const notYou = async () => {
    await signOutOfSession();
    clearDeviceData();
    window.location.assign(loginPath(connectPath(requestId)));
  };

  const account = user && (
    <>
      <span className="text-foreground font-medium break-all" data-testid="redirect-host">{request.redirectHost}</span>
      {` · ${t("connect.consentAs", { name: shownName(user), username: user.username })} · `}
      <button type="button" className="text-link" onClick={() => void notYou()}>
        {t("connect.notYou")}
      </button>
    </>
  );

  // The app names itself: <bdi> keeps right-to-left text from reordering the words around it
  return (
    <AuthPage header={<ConnectHeader clientName={name} title={<Trans t={t} i18nKey="connect.consentTitle" values={{ name }} components={{ name: <bdi /> }} />} text={account} />}>
      <AccessFields choice={choice} isDisabled={isPending} />

      <ActionFooter>
        <div className="connect-actions">
          <p className="hint text-center">{t("connect.note")}</p>
          <AsyncButton variant="secondary" isDisabled={isPending} onPress={cancel}>
            {t("connect.cancel")}
          </AsyncButton>
          <AsyncButton variant="primary" isDisabled={!choice.isValid || isPending} onPress={allow}>
            {t("connect.allow")}
          </AsyncButton>
        </div>
      </ActionFooter>
    </AuthPage>
  );
};
