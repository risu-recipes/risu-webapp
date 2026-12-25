import type { FC } from "react";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { WorkingState } from "@/components/loading/workingState";
import { formatDateTime } from "@/utils/dates/formatDate";
import { useRestoring } from "./useRestoring";

interface RestoringProps {
  /** When the backup was made that the server restarts with */
  createdAt: string;
}

/** Takes the place of the page while the server restarts with a backup; goes on to the login by itself. */
export const Restoring: FC<RestoringProps> = ({ createdAt }) => {
  const { t } = useTranslation(["admin", "common"]);
  const state = useRestoring();
  return (
    <WorkingState
      title={t("backups.restoring.title")}
      actions={state !== "waiting" && (
        <Button variant="secondary" onPress={() => window.location.reload()}>
          {t("common:actions.reload")}
        </Button>
      )}
    >
      {t(`backups.restoring.${state}`, { time: formatDateTime(createdAt) })}
    </WorkingState>
  );
};
