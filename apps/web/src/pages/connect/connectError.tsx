import type { ConnectErrorReason } from "@risu/shared/mcpAccess";
import type { FC } from "react";
import { buttonVariants, Card } from "@heroui/react";
import { connectErrorReasons } from "@risu/shared/mcpAccess";
import { CircleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { AuthPage } from "../../components/authPage/authPage";
import { useInstance } from "../../hooks/useInstance";
import { mcpUrl } from "../../utils/integrations/mcpConfig";

/** The reasons this page can show; cancelling is listed among the others so nobody worries after a Cancel */
const listedReasons = ["expired", "mcp_disabled", "invalid_resource", "invalid_redirect", "cancelled"] as const;

interface ConnectErrorProps {
  reason: ConnectErrorReason;
}

/** "The app can't connect": why, the other reasons this page shows, and the way back to the app. Never sends the browser to the app. */
export const ConnectError: FC<ConnectErrorProps> = ({ reason }) => {
  const { t } = useTranslation("integrations");
  const { instance } = useInstance();
  const others = listedReasons.filter((other) => other !== reason);
  // The address the person should have given the app, for "invalid_resource"
  const values = { url: mcpUrl(instance?.publicUrl ?? window.location.origin) };
  return (
    <AuthPage
      header={(
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="status-icon" data-status="danger">
            <CircleAlert className="size-7" aria-hidden />
          </span>
          <h1 className="hero-title">{t("connect.errorTitle")}</h1>
          <p className="text-muted">{t(`connect.reason.${reason}`, values)}</p>
        </div>
      )}
    >
      <Card className="list-card">
        <h2 className="px-4 py-3 font-semibold">{t("connect.otherReasons")}</h2>
        <ul>
          {others.map((other) => (
            <li key={other} className="border-separator hint border-t px-4 py-2.5">
              {t(`connect.reason.${other}`, values)}
            </li>
          ))}
        </ul>
      </Card>
      <Link to="/" className={`${buttonVariants({ variant: "secondary", fullWidth: true })} mt-auto`}>
        {t("connect.goHome")}
      </Link>
    </AuthPage>
  );
};

const isReason = (value: string | null): value is ConnectErrorReason => (connectErrorReasons as readonly (string | null)[]).includes(value);

/** `/connect/error?reason=`: where the server sends the browser when it must not go back to the app */
export const ConnectErrorPage: FC = () => {
  const [params] = useSearchParams();
  const reason = params.get("reason");
  return <ConnectError reason={isReason(reason) ? reason : "expired"} />;
};
