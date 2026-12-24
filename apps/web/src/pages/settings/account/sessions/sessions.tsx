import type { FC } from "react";
import { Button, Card, ListBox } from "@heroui/react";
import { LogOut } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { listSessions, revokeOtherSessions, revokeSession } from "../../../../api/auth";
import { ConfirmDialog } from "../../../../components/confirmDialog/confirmDialog";
import { RowsLoading } from "../../../../components/loading/rowsLoading";
import { SectionError } from "../../../../components/sectionError/sectionError";
import { SettingsRow } from "../../../../components/settingsRow/settingsRow";
import { useAsync } from "../../../../hooks/useAsync";
import { useToastAction } from "../../../../hooks/useToastAction";
import { sessionViews } from "../../../../utils/auth/sessions";
import { SessionRow } from "./sessionRow";

// The current session comes first in the list, so it is always among these
const COLLAPSED_COUNT = 5;

/** The sessions of the account with the one of this browser marked, a log out on each, and the red row that ends all others. */
export const Sessions: FC = () => {
  const { t } = useTranslation(["settings", "common"]);
  const [version, setVersion] = useState(0);
  const load = useCallback(() => listSessions(), []);
  const { data, error, retry } = useAsync(load, version);
  const { isPending, run } = useToastAction();
  const views = useMemo(() => (data ? sessionViews(data.sessions, data.currentId) : []), [data]);
  const [now] = useState(() => new Date());
  const [confirming, setConfirming] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? views : views.slice(0, COLLAPSED_COUNT);
  const reload = () => setVersion((count) => count + 1);

  if (error) {
    return <SectionError message={t("security.loadFailed")} onRetry={retry} />;
  }
  if (!data) return <RowsLoading lead="small-icon" trailing="button" />;

  const logOut = async (token: string) => {
    if (await run(() => revokeSession(token), { success: t("sessions.loggedOut"), failure: t("sessions.failed") })) reload();
  };
  const logOutOthers = async () => {
    const done = await run(revokeOtherSessions, { success: t("sessions.loggedOutOthers"), failure: t("sessions.failed") });
    setConfirming(false);
    if (done) reload();
  };

  return (
    <div className="flex flex-col gap-6">
      <Card className="list-card">
        {shown.map((session) => (
          <SessionRow key={session.id} session={session} now={now} isDisabled={isPending} onLogOut={() => void logOut(session.token)} />
        ))}
      </Card>
      {!showAll && views.length > COLLAPSED_COUNT && (
        <Button variant="secondary" fullWidth onPress={() => setShowAll(true)}>
          {t("sessions.showAll", { count: views.length })}
        </Button>
      )}
      {views.length > 1 && (
        <div className="flex flex-col gap-2">
          <Card className="list-card">
            <ListBox aria-label={t("sessions.logOutOthers")}>
              <SettingsRow id="log-out-others" variant="danger" icon={<LogOut />} title={t("sessions.logOutOthers")} isDisabled={isPending} onPress={() => setConfirming(true)} />
            </ListBox>
          </Card>
          <p className="hint px-1">{t("sessions.logOutOthersText")}</p>
        </div>
      )}
      <ConfirmDialog
        isOpen={confirming}
        onClose={() => setConfirming(false)}
        title={t("sessions.confirmTitle")}
        confirmLabel={t("sessions.logOutOthers")}
        isPending={isPending}
        onConfirm={logOutOthers}
      >
        <p>{t("sessions.confirmText", { count: views.length - 1 })}</p>
      </ConfirmDialog>
    </div>
  );
};
