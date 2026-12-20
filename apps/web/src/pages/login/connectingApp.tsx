import type { ConnectRequest } from "@risu/shared/mcpAccess";
import type { FC } from "react";
import { useEffect, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { denyConnect, getConnectRequest } from "../../api/oauth";
import { ConnectHeader } from "../../components/connectHeader/connectHeader";
import { useToastAction } from "../../hooks/useToastAction";

/** The app waiting at the consent page the login returns to; null without one, or when the request is gone (the consent page explains that) */
export function useConnectingApp(requestId: string | null): ConnectRequest | null {
  const [app, setApp] = useState<{ requestId: string; request: ConnectRequest } | null>(null);
  useEffect(() => {
    if (!requestId) return;
    let isStale = false;
    getConnectRequest(requestId).then(
      (request) => !isStale && setApp({ requestId, request }),
      () => {}
    );
    return () => {
      isStale = true;
    };
  }, [requestId]);
  return app && app.requestId === requestId ? app.request : null;
}

/** "Log in to connect <app>", with the app's tile beside this instance's logo */
export const ConnectLoginHeader: FC<{ app: ConnectRequest }> = ({ app }) => {
  const { t } = useTranslation("integrations");
  const name = app.clientName;
  return (
    <ConnectHeader
      clientName={name}
      host={app.redirectHost}
      title={<Trans t={t} i18nKey="connect.loginTitle" values={{ name }} components={{ name: <bdi /> }} />}
      text={<Trans t={t} i18nKey="connect.loginText" values={{ name, host: window.location.host }} components={{ strong: <strong className="text-foreground font-semibold" />, name: <bdi /> }} />}
    />
  );
};

/** "Not now? Cancel and go back to <app>": tells the app no and returns there */
export const ConnectCancel: FC<{ app: ConnectRequest; requestId: string }> = ({ app, requestId }) => {
  const { t } = useTranslation("integrations");
  const { isPending, run } = useToastAction();
  const cancel = () => run(async () => window.location.assign((await denyConnect(requestId)).redirectTo), { failure: t("connect.cancelFailed") });
  return (
    <p>
      <Trans
        t={t}
        i18nKey="connect.loginCancel"
        values={{ name: app.clientName }}
        components={{ cancel: <button type="button" className="text-link" disabled={isPending} onClick={() => void cancel()} /> }}
      />
    </p>
  );
};
