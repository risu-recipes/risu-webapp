import type { FC } from "react";
import { Timer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/dialogs/confirmDialog/confirmDialog";

interface CookLeaveDialogProps {
  isOpen: boolean;
  /** Timers that would stop */
  count: number;
  onStay: () => void;
  onLeave: () => void;
}

/** "Stop cooking?" while timers run */
export const CookLeaveDialog: FC<CookLeaveDialogProps> = ({ isOpen, count, onStay, onLeave }) => {
  const { t } = useTranslation("recipe");
  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onStay}
      title={t("timer.leaveTitle")}
      status="warning"
      icon={<Timer />}
      cancelLabel={t("timer.keepCooking")}
      confirmLabel={t("timer.stopAndLeave")}
      onConfirm={onLeave}
    >
      <p>{t("timer.leaveText", { count })}</p>
    </ConfirmDialog>
  );
};
