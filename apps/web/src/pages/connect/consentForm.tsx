import type { ConnectRequest, ConsentResult } from "@risu/shared/mcpAccess";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { defaultAccessDays, defaultAreaAccess } from "@risu/shared/mcpAccess";
import { shownName } from "@risu/shared/user";
import { Info } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";
import { signOutOfSession } from "../../api/auth";
import { allowConnect, denyConnect } from "../../api/oauth";
import { AccessFields } from "../../components/accessPicker/accessFields";
import { useAccessChoice } from "../../components/accessPicker/useAccessChoice";
import { AsyncButton } from "../../components/asyncButton/asyncButton";
import { AuthPage } from "../../components/authPage/authPage";
import { ConnectHeader } from "../../components/connectHeader/connectHeader";
import { UserAvatar } from "../../components/userAvatar/userAvatar";
import { useAuth } from "../../contexts/authContext";
import { useToastAction } from "../../hooks/useToastAction";
import { loginPath } from "../../utils/auth/accessRules";
import { connectPath } from "../../utils/integrations/connect";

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
  // The app names itself: isolate the name so right-to-left text cannot reorder the words around it
  const components = { strong: <strong className="text-foreground font-semibold" />, name: <bdi /> };

  const allow = () => run(async () => onAllowed(await allowConnect(requestId, { scopes: choice.scopes, days: choice.days ?? defaultAccessDays })), { failure: t("connect.allowFailed") });
  const cancel = () => run(async () => window.location.assign((await denyConnect(requestId)).redirectTo), { failure: t("connect.cancelFailed") });
  const notYou = async () => {
    await signOutOfSession();
    window.location.assign(loginPath(connectPath(requestId)));
  };

  return (
    <AuthPage header={<ConnectHeader clientName={name} host={request.redirectHost} title={<Trans t={t} i18nKey="connect.consentTitle" values={{ name }} components={components} />} text={t("connect.consentText")} />}>
      {user && (
        <Card className="flex-row items-center gap-3 px-4 py-3">
          <UserAvatar name={shownName(user)} image={user.image} size="sm" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-semibold">{shownName(user)}</span>
            <span className="hint truncate">@{user.username}</span>
          </span>
          <button type="button" className="text-link text-sm" onClick={() => void notYou()}>
            {t("connect.notYou")}
          </button>
        </Card>
      )}

      <AccessFields choice={choice} label={<Trans t={t} i18nKey="connect.mayDo" values={{ name }} components={components} />} isDisabled={isPending} />

      <Card className="flex-row items-start gap-2.5 px-4 py-3">
        <Info className="text-muted mt-0.5 size-4.5 shrink-0" aria-hidden />
        <p className="hint">
          <Trans t={t} i18nKey="connect.note" values={{ name, host: request.redirectHost }} components={components} />
        </p>
      </Card>

      <div className="flex flex-col gap-2">
        <AsyncButton variant="primary" fullWidth isDisabled={!choice.isValid || isPending} onPress={allow}>
          {t("connect.allow")}
        </AsyncButton>
        <AsyncButton variant="secondary" fullWidth isDisabled={isPending} onPress={cancel}>
          {t("connect.cancel")}
        </AsyncButton>
      </div>
    </AuthPage>
  );
};
