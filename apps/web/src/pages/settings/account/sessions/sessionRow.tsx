import type { FC } from "react";
import type { SessionView } from "../../../../utils/auth/sessions";
import { Chip } from "@heroui/react";
import { Monitor } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AsyncButton } from "../../../../components/asyncButton/asyncButton";
import { deviceText, isActiveNow } from "../../../../utils/auth/sessions";
import { elapsedTimeString } from "../../../../utils/timeUtils";

interface SessionRowProps {
  session: SessionView;
  now: Date;
  isDisabled: boolean;
  onLogOut: () => Promise<unknown>;
}

export const SessionRow: FC<SessionRowProps> = ({ session, now, isDisabled, onLogOut }) => {
  const { t } = useTranslation("settings");
  const { key, values } = deviceText(session.device);
  const activity = isActiveNow(session.updatedAt, now) ? t("sessions.activeNow") : t("sessions.active", { elapsed: elapsedTimeString(session.updatedAt, now) });
  return (
    <div className="list-row px-4 py-3" data-current={session.isCurrent || undefined}>
      <Monitor className="text-muted size-4" aria-hidden />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="row-title truncate">{t(key, values)}</span>
        <span className="hint">{activity}</span>
      </span>
      {session.isCurrent ? (
        <Chip size="sm" color="success" variant="soft">{t("sessions.current")}</Chip>
      ) : (
        <AsyncButton size="sm" variant="outline" isDisabled={isDisabled} onPress={onLogOut}>
          {t("sessions.logOut")}
        </AsyncButton>
      )}
    </div>
  );
};
