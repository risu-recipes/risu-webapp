import type { ConsentResult } from "@risu/shared/mcpAccess";
import type { FC } from "react";
import { Card, linkVariants } from "@heroui/react";
import { Check } from "lucide-react";
import { useEffect } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";
import { AuthPage } from "../../components/authPage/authPage";
import { formatDate } from "../../utils/admin/formatDate";
import { areaIcons, grantedAreas } from "../../utils/integrations/accessText";

/** Long enough to read the summary, short enough not to wonder whether anything happens */
export const redirectDelayMs = 2500;

interface ConnectDoneProps {
  result: ConsentResult;
}

/** "Connected": what the app may now do and until when, then the browser goes back to the app by itself. */
export const ConnectDone: FC<ConnectDoneProps> = ({ result }) => {
  const { t } = useTranslation("integrations");
  const name = result.clientName;
  const host = result.redirectHost;

  useEffect(() => {
    const timer = window.setTimeout(() => window.location.assign(result.redirectTo), redirectDelayMs);
    return () => window.clearTimeout(timer);
  }, [result.redirectTo]);

  return (
    <AuthPage
      header={(
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="status-icon" data-status="success">
            <Check className="size-7" aria-hidden />
          </span>
          <h1 className="hero-title">{t("connect.doneTitle", { name })}</h1>
          <p className="text-muted">{t("connect.doneText", { name, host })}</p>
        </div>
      )}
      footer={(
        <p>
          <Trans t={t} i18nKey="connect.doneSettings" components={{ goto: <Link to="/settings/mcp" className={linkVariants().base()} /> }} />
        </p>
      )}
    >
      <section className="flex flex-col gap-2">
        <h2 className="section-label px-1">{t("connect.doneMay", { name })}</h2>
        <Card className="list-card">
          <ul>
            {grantedAreas(result.scopes).map(({ area, level }) => {
              const Icon = areaIcons[area];
              return (
                <li key={area} className="info-row py-2.5">
                  <Icon aria-hidden />
                  <span className="flex-1">{t(`access.area.${area}`)}</span>
                  <span className="hint">{t(`access.level.${level}`)}</span>
                </li>
              );
            })}
          </ul>
        </Card>
        <p className="hint px-1">{result.expiresAt ? t("connect.endsOn", { date: formatDate(result.expiresAt) }) : t("connect.endsNever")}</p>
      </section>
    </AuthPage>
  );
};
