import type { FC } from "react";
import type { ReportAction } from "../../../../api/adminReports";
import { Label, TextArea, TextField } from "@heroui/react";
import { maxReportNoteLength } from "@risu/shared/report";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../../components/confirmDialog/confirmDialog";

interface ReportActionDialogProps {
  action: ReportAction;
  isPending: boolean;
  onConfirm: (note: string) => void;
  onClose: () => void;
}

/** Asks to confirm one report action, with an optional note kept with the resolution. */
export const ReportActionDialog: FC<ReportActionDialogProps> = ({ action, isPending, onConfirm, onClose }) => {
  const { t } = useTranslation("admin");
  const [note, setNote] = useState("");
  return (
    <ConfirmDialog
      isOpen
      onClose={onClose}
      title={t(`reports.confirm.${action}.title`)}
      status={action === "dismiss" || action === "resolve" ? "accent" : "danger"}
      confirmLabel={t(`reports.confirm.${action}.button`)}
      onConfirm={() => onConfirm(note)}
      isPending={isPending}
    >
      <p>{t(`reports.confirm.${action}.text`)}</p>
      <TextField value={note} onChange={setNote} maxLength={maxReportNoteLength}>
        <Label>{t("reports.noteLabel")}</Label>
        <TextArea rows={3} />
      </TextField>
    </ConfirmDialog>
  );
};
